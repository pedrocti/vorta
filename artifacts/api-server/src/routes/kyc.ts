import { Router } from "express";
import { db } from "@workspace/db";
import { kycDocumentsTable, kycProfilesTable, usersTable } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import { encryptTaxId, last4 as taxIdLast4Fn, maskTaxId } from "@workspace/kyc-crypto";
import { screenSanctions } from "../lib/ofac-stub";
import multer from "multer";
import { requireAuth } from "../middlewares/requireAuth";
import { generateId } from "../lib/id";
import { saveFile, readFile, deleteFile, generateStorageKey } from "@workspace/storage";
import { sendEmail } from "@workspace/email";
import { appBaseUrl } from "../lib/appUrl";

const router = Router();

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ACCEPTED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);
const ACCEPTED_EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};
const ACCEPTED_DOC_TYPES = new Set(["ID_FRONT", "ID_BACK", "PROOF_OF_ADDRESS", "SELFIE"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
});

function mapKycDocument(doc: typeof kycDocumentsTable.$inferSelect) {
  return {
    id: doc.id,
    userId: doc.userId,
    documentType: doc.documentType,
    status: doc.status,
    originalFilename: doc.originalFilename,
    contentType: doc.contentType,
    fileSize: doc.fileSize,
    fileUrl: `/api/kyc/documents/${doc.id}/file`, // signed-like virtual URL the frontend can request
    reviewedBy: doc.reviewedBy ?? null,
    reviewNotes: doc.reviewNotes ?? null,
    createdAt: doc.createdAt.toISOString(),
    reviewedAt: doc.reviewedAt?.toISOString() ?? null,
  };
}

// GET /api/kyc/documents — user's own docs
router.get("/documents", requireAuth, async (req, res) => {
  const docs = await db
    .select()
    .from(kycDocumentsTable)
    .where(eq(kycDocumentsTable.userId, req.user!.userId));
  res.json(docs.map(mapKycDocument));
});

// POST /api/kyc/documents — multipart upload
router.post("/documents", requireAuth, upload.single("file"), async (req, res) => {
  const documentType = req.body?.documentType as string | undefined;

  if (!documentType || !ACCEPTED_DOC_TYPES.has(documentType)) {
    res.status(400).json({ error: "documentType must be one of: ID_FRONT, ID_BACK, PROOF_OF_ADDRESS, SELFIE" });
    return;
  }

  if (!req.file) {
    res.status(400).json({ error: "file is required" });
    return;
  }

  if (!ACCEPTED_TYPES.has(req.file.mimetype)) {
    res.status(400).json({ error: `Unsupported file type. Accepted: PDF, JPG, PNG, WebP, HEIC` });
    return;
  }

  if (req.file.size > MAX_FILE_SIZE) {
    res.status(400).json({ error: "File exceeds 10 MB limit" });
    return;
  }

  const extension = ACCEPTED_EXT[req.file.mimetype] ?? "bin";
  const storageKey = generateStorageKey("kyc", req.user!.userId, extension);

  try {
    await saveFile(storageKey, req.file.buffer, req.log);
  } catch (err) {
    req.log.error({ err }, "Failed to save KYC upload to storage");
    res.status(500).json({ error: "Failed to save file. Please try again." });
    return;
  }

  // Ensure a DRAFT profile exists (create if user has none). Documents are
  // now child rows under profiles.
  const profileId = await ensureDraftProfile(req.user!.userId);

  const [doc] = await db
    .insert(kycDocumentsTable)
    .values({
      id: generateId("kyc"),
      userId: req.user!.userId,
      profileId,
      documentType: documentType as "ID_FRONT" | "ID_BACK" | "PROOF_OF_ADDRESS" | "SELFIE",
      storageKey,
      originalFilename: req.file.originalname,
      contentType: req.file.mimetype,
      fileSize: req.file.size,
      status: "PENDING",
    })
    .returning();

  res.status(201).json(mapKycDocument(doc));
});

// GET /api/kyc/documents/:id — metadata (owner or admin)
router.get("/documents/:id", requireAuth, async (req, res) => {
  const [doc] = await db
    .select()
    .from(kycDocumentsTable)
    .where(eq(kycDocumentsTable.id, req.params["id"] as string))
    .limit(1);
  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  const [user] = await db
    .select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, req.user!.userId))
    .limit(1);

  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
  if (doc.userId !== req.user!.userId && !isAdmin) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  res.json(mapKycDocument(doc));
});

// GET /api/kyc/documents/:id/file — stream the actual file bytes
router.get("/documents/:id/file", requireAuth, async (req, res) => {
  const [doc] = await db
    .select()
    .from(kycDocumentsTable)
    .where(eq(kycDocumentsTable.id, req.params["id"] as string))
    .limit(1);
  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  const [user] = await db
    .select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, req.user!.userId))
    .limit(1);

  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
  if (doc.userId !== req.user!.userId && !isAdmin) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  try {
    const { buffer } = await readFile(doc.storageKey, req.log);
    res.setHeader("Content-Type", doc.contentType);
    res.setHeader("Content-Length", buffer.length.toString());
    res.setHeader("Content-Disposition", `inline; filename="${doc.originalFilename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`);
    res.setHeader("Cache-Control", "private, max-age=0, no-cache");
    res.end(buffer);
  } catch (err) {
    req.log.error({ err, storageKey: doc.storageKey }, "Failed to read KYC file from storage");
    res.status(500).json({ error: "Could not retrieve file" });
  }
});

// DELETE /api/kyc/documents/:id — only PENDING + owner
router.delete("/documents/:id", requireAuth, async (req, res) => {
  const [doc] = await db
    .select()
    .from(kycDocumentsTable)
    .where(
      and(
        eq(kycDocumentsTable.id, req.params["id"] as string),
        eq(kycDocumentsTable.userId, req.user!.userId),
      ),
    )
    .limit(1);

  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  if (doc.status === "APPROVED") {
    res.status(409).json({ error: "Approved documents cannot be deleted. Contact support to reset." });
    return;
  }
  // PENDING and REJECTED both deletable — user can resubmit after rejection.

  // Best-effort delete from storage; even if it fails the DB row goes
  try {
    await deleteFile(doc.storageKey, req.log);
  } catch (err) {
    req.log.warn({ err, storageKey: doc.storageKey }, "Storage delete failed; orphaned file may remain");
  }

  await db.delete(kycDocumentsTable).where(eq(kycDocumentsTable.id, doc.id));
  res.json({ success: true, message: "Document deleted" });
});

// Multer error handler — kicks in when file too large or other multer issues
router.use((err: unknown, _req: import("express").Request, res: import("express").Response, _next: import("express").NextFunction) => {
  if (err && typeof err === "object" && "code" in err) {
    const code = (err as { code: string }).code;
    if (code === "LIMIT_FILE_SIZE") {
      res.status(400).json({ error: "File exceeds 10 MB limit" });
      return;
    }
    if (code === "LIMIT_FILE_COUNT") {
      res.status(400).json({ error: "Only one file per upload" });
      return;
    }
    if (code === "LIMIT_UNEXPECTED_FILE") {
      res.status(400).json({ error: "Unexpected file field. Use 'file'." });
      return;
    }
  }
  res.status(500).json({ error: "Upload failed" });
});


// ============================================================================
// KYC Profile — one per user
// ============================================================================

async function ensureDraftProfile(userId: string): Promise<string> {
  const [existing] = await db
    .select({ id: kycProfilesTable.id })
    .from(kycProfilesTable)
    .where(eq(kycProfilesTable.userId, userId))
    .limit(1);
  if (existing) return existing.id;

  const [created] = await db
    .insert(kycProfilesTable)
    .values({ id: generateId("kycp"), userId, status: "DRAFT" })
    .returning({ id: kycProfilesTable.id });
  return created.id;
}

function mapKycProfile(p: typeof kycProfilesTable.$inferSelect) {
  const jurisdictionRaw = p.primaryTaxResidency;
  const jurisdiction = jurisdictionRaw === "US" || jurisdictionRaw === "UK" ? jurisdictionRaw : "OTHER";
  return {
    id: p.id,
    userId: p.userId,
    status: p.status,
    legalFirstName: p.legalFirstName,
    legalMiddleName: p.legalMiddleName,
    legalLastName: p.legalLastName,
    dateOfBirth: p.dateOfBirth,
    nationality: p.nationality,
    countryOfResidence: p.countryOfResidence,
    addressLine1: p.addressLine1,
    addressLine2: p.addressLine2,
    addressCity: p.addressCity,
    addressStateRegion: p.addressStateRegion,
    addressPostcode: p.addressPostcode,
    addressCountry: p.addressCountry,
    phoneCountryCode: p.phoneCountryCode,
    phoneNumber: p.phoneNumber,
    occupation: p.occupation,
    employmentStatus: p.employmentStatus,
    employerName: p.employerName,
    sourceOfFunds: p.sourceOfFunds,
    sourceOfFundsOther: p.sourceOfFundsOther,
    monthlyVolumeBand: p.monthlyVolumeBand,
    accountPurpose: p.accountPurpose,
    accountPurposeOther: p.accountPurposeOther,
    primaryTaxResidency: p.primaryTaxResidency,
    taxIdMasked: p.taxIdLast4 ? maskTaxId(p.taxIdLast4, jurisdiction) : null,
    taxIdLast4: p.taxIdLast4,
    additionalTaxResidencies: p.additionalTaxResidencies,
    isPep: p.isPep,
    pepDetails: p.pepDetails,
    isSanctioned: p.isSanctioned,
    sanctionedDetails: p.sanctionedDetails,
    isBeneficialOwner: p.isBeneficialOwner,
    consentTermsAt: p.consentTermsAt?.toISOString() ?? null,
    consentPrivacyAt: p.consentPrivacyAt?.toISOString() ?? null,
    consentKycProcessingAt: p.consentKycProcessingAt?.toISOString() ?? null,
    consentRescreeningAt: p.consentRescreeningAt?.toISOString() ?? null,
    truthAttestationAt: p.truthAttestationAt?.toISOString() ?? null,
    submittedAt: p.submittedAt?.toISOString() ?? null,
    reviewNotes: p.reviewNotes ?? null,
    rejectionReason: p.rejectionReason ?? null,
    screeningResult: p.screeningResult ?? null,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

// GET /api/kyc/profile — get (or auto-create draft) profile for current user
router.get("/profile", requireAuth, async (req, res) => {
  const profileId = await ensureDraftProfile(req.user!.userId);
  const [profile] = await db.select().from(kycProfilesTable).where(eq(kycProfilesTable.id, profileId)).limit(1);
  if (!profile) {
    res.status(500).json({ error: "Failed to load profile" });
    return;
  }
  res.json(mapKycProfile(profile));
});

// PATCH /api/kyc/profile — partial update (only while DRAFT or REJECTED)
router.patch("/profile", requireAuth, async (req, res) => {
  const profileId = await ensureDraftProfile(req.user!.userId);
  const [profile] = await db.select().from(kycProfilesTable).where(eq(kycProfilesTable.id, profileId)).limit(1);
  if (!profile) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }
  if (profile.status !== "DRAFT" && profile.status !== "REJECTED") {
    res.status(409).json({ error: `Cannot edit profile in status ${profile.status}` });
    return;
  }

  // Whitelist of fields the user is allowed to update
  const b = req.body ?? {};
  const update: Partial<typeof kycProfilesTable.$inferInsert> = {};
  const ALLOWED_STRINGS = [
    "legalFirstName", "legalMiddleName", "legalLastName", "dateOfBirth",
    "nationality", "countryOfResidence",
    "addressLine1", "addressLine2", "addressCity", "addressStateRegion", "addressPostcode", "addressCountry",
    "phoneCountryCode", "phoneNumber",
    "occupation", "employerName", "sourceOfFundsOther", "accountPurposeOther",
    "pepDetails", "sanctionedDetails",
  ] as const;
  for (const k of ALLOWED_STRINGS) {
    if (k in b) (update as Record<string, unknown>)[k] = b[k] === "" ? null : b[k];
  }
  const ALLOWED_ENUMS: Record<string, readonly string[]> = {
    employmentStatus: ["EMPLOYED", "SELF_EMPLOYED", "STUDENT", "RETIRED", "UNEMPLOYED", "OTHER"],
    sourceOfFunds: ["SALARY", "BUSINESS_INCOME", "INVESTMENTS", "INHERITANCE", "GIFT", "SAVINGS", "OTHER"],
    monthlyVolumeBand: ["UNDER_1K", "1K_TO_10K", "10K_TO_50K", "50K_TO_250K", "OVER_250K"],
    accountPurpose: ["PERSONAL_INVESTMENT", "TRADING", "SAVINGS", "REMITTANCES", "BUSINESS", "OTHER"],
    primaryTaxResidency: ["US", "UK", "OTHER"],
  };
  for (const [k, values] of Object.entries(ALLOWED_ENUMS)) {
    if (k in b) {
      if (b[k] === null || b[k] === "") {
        (update as Record<string, unknown>)[k] = null;
      } else if (values.includes(b[k])) {
        (update as Record<string, unknown>)[k] = b[k];
      } else {
        res.status(400).json({ error: `Invalid value for ${k}` });
        return;
      }
    }
  }
  const ALLOWED_BOOLS = ["isPep", "isSanctioned", "isBeneficialOwner"] as const;
  for (const k of ALLOWED_BOOLS) {
    if (k in b) (update as Record<string, unknown>)[k] = Boolean(b[k]);
  }

  // Consents — user sets to a truthy value → we stamp with server time
  const CONSENT_FIELDS = [
    "consentTermsAt", "consentPrivacyAt", "consentKycProcessingAt",
    "consentRescreeningAt", "truthAttestationAt",
  ] as const;
  for (const k of CONSENT_FIELDS) {
    if (k in b) (update as Record<string, unknown>)[k] = b[k] ? new Date() : null;
  }

  // Tax ID: if provided, encrypt server-side and never round-trip plaintext
  if (typeof b.taxId === "string" && b.taxId.length > 0) {
    try {
      const { cipher, last4 } = encryptTaxId(b.taxId);
      (update as Record<string, unknown>)["taxIdCipher"] = cipher;
      (update as Record<string, unknown>)["taxIdLast4"] = last4;
    } catch (err) {
      req.log.error({ err }, "Failed to encrypt tax ID");
      res.status(503).json({ error: "We can't save tax IDs right now. Please try again later or contact support; your earlier steps are saved." });
      return;
    }
  } else if (b.taxId === null) {
    (update as Record<string, unknown>)["taxIdCipher"] = null;
    (update as Record<string, unknown>)["taxIdLast4"] = null;
  }

  // additionalTaxResidencies: pass-through if present (jsonb)
  if ("additionalTaxResidencies" in b) {
    (update as Record<string, unknown>)["additionalTaxResidencies"] = b.additionalTaxResidencies;
  }

  const [updated] = await db.update(kycProfilesTable).set(update).where(eq(kycProfilesTable.id, profileId)).returning();
  res.json(mapKycProfile(updated));
});

// POST /api/kyc/profile/submit — final submit; validates + screens + moves to SUBMITTED
router.post("/profile/submit", requireAuth, async (req, res) => {
  const profileId = await ensureDraftProfile(req.user!.userId);
  const [profile] = await db.select().from(kycProfilesTable).where(eq(kycProfilesTable.id, profileId)).limit(1);
  if (!profile) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }
  if (profile.status !== "DRAFT" && profile.status !== "REJECTED") {
    res.status(409).json({ error: `Cannot submit profile in status ${profile.status}` });
    return;
  }

  // Required-field validation
  const missing: string[] = [];
  const REQUIRED = [
    "legalFirstName", "legalLastName", "dateOfBirth", "nationality", "countryOfResidence",
    "addressLine1", "addressCity", "addressCountry", "phoneCountryCode", "phoneNumber",
    "occupation", "employmentStatus", "sourceOfFunds", "monthlyVolumeBand", "accountPurpose",
    "primaryTaxResidency",
  ] as const;
  for (const f of REQUIRED) {
    const v = (profile as unknown as Record<string, unknown>)[f];
    if (v === null || v === undefined || v === "") missing.push(f);
  }
  if (!profile.taxIdCipher) missing.push("taxId");
  if (!profile.consentTermsAt) missing.push("consentTerms");
  if (!profile.consentPrivacyAt) missing.push("consentPrivacy");
  if (!profile.consentKycProcessingAt) missing.push("consentKycProcessing");
  if (!profile.truthAttestationAt) missing.push("truthAttestation");
  if (missing.length > 0) {
    res.status(400).json({ error: "Required fields missing", missingFields: missing });
    return;
  }

  // All 4 documents must be uploaded
  const docs = await db
    .select({ documentType: kycDocumentsTable.documentType })
    .from(kycDocumentsTable)
    .where(eq(kycDocumentsTable.profileId, profileId));
  const docTypes = new Set(docs.map((d) => d.documentType));
  const REQUIRED_DOCS = ["ID_FRONT", "ID_BACK", "PROOF_OF_ADDRESS", "SELFIE"] as const;
  const missingDocs = REQUIRED_DOCS.filter((t) => !docTypes.has(t));
  if (missingDocs.length > 0) {
    res.status(400).json({ error: "Required documents missing", missingDocuments: missingDocs });
    return;
  }

  // OFAC/sanctions screening (currently stub; production requires real service)
  const fullName = `${profile.legalFirstName ?? ""} ${profile.legalLastName ?? ""}`.trim();
  const screening = await screenSanctions({
    fullName,
    dateOfBirth: profile.dateOfBirth,
    nationality: profile.nationality,
    countryOfResidence: profile.countryOfResidence,
  });

  await db.update(kycProfilesTable).set({
    status: "SUBMITTED",
    submittedAt: new Date(),
    screeningResult: screening.result,
    screeningNotes: screening.notes,
    screeningPerformedAt: screening.performedAt,
  }).where(eq(kycProfilesTable.id, profileId));

  void (async () => {
    try {
      const admins = await db
        .select({ email: usersTable.email })
        .from(usersTable)
        .where(and(inArray(usersTable.role, ["ADMIN", "SUPER_ADMIN"]), eq(usersTable.isActive, true)));
      const [submittingUser] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
      const adminUrl = `${appBaseUrl()}/admin/kyc`;
      for (const admin of admins) {
        await sendEmail(
          "kycSubmittedAdmin",
          admin.email,
          {
            userName: submittingUser ? `${submittingUser.firstName} ${submittingUser.lastName}`.trim() : req.user!.email,
            userEmail: submittingUser?.email ?? req.user!.email,
            submittedAt: new Date(),
            adminUrl,
          },
        );
      }
    } catch (err) {
      req.log.error({ err, userId: req.user!.userId }, "Failed to send KYC submitted admin notification");
    }
  })();

  res.json({ success: true, message: "Submitted for review. You will be notified within 1-3 business days." });
});

export { mapKycDocument };
export default router;
