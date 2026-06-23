import { Router } from "express";
import { db } from "@workspace/db";
import { kycDocumentsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { generateId } from "../lib/id";

const router = Router();

function mapKycDocument(doc: typeof kycDocumentsTable.$inferSelect) {
  return {
    id: doc.id,
    userId: doc.userId,
    documentType: doc.documentType,
    fileUrl: doc.fileUrl,
    status: doc.status,
    reviewedBy: doc.reviewedBy ?? null,
    reviewNotes: doc.reviewNotes ?? null,
    createdAt: doc.createdAt.toISOString(),
    reviewedAt: doc.reviewedAt?.toISOString() ?? null,
  };
}

// GET /api/kyc/documents
router.get("/documents", requireAuth, async (req, res) => {
  const docs = await db
    .select()
    .from(kycDocumentsTable)
    .where(eq(kycDocumentsTable.userId, req.user!.userId));

  res.json(docs.map(mapKycDocument));
});

// POST /api/kyc/documents
router.post("/documents", requireAuth, async (req, res) => {
  const { documentType, fileUrl } = req.body;

  if (!documentType || !fileUrl) {
    res.status(400).json({ error: "documentType and fileUrl required" });
    return;
  }

  const [doc] = await db
    .insert(kycDocumentsTable)
    .values({
      id: generateId("kyc"),
      userId: req.user!.userId,
      documentType,
      fileUrl,
      status: "PENDING",
    })
    .returning();

  res.status(201).json(mapKycDocument(doc));
});

export { mapKycDocument };
export default router;
