// Loan applications. Applying is not approval: an admin reviews each one and the team
// contacts the client for the next step. Nothing here lends or moves money.
//
// Users:
//   POST /api/loans/applications              apply
//   GET  /api/loans/applications              my applications
//   GET  /api/loans/applications/:id
//   POST /api/loans/applications/:id/withdraw
// Admins:
//   GET  /api/admin/loans?status=open|all|SUBMITTED|IN_REVIEW|CONTACTED|APPROVED|DECLINED|WITHDRAWN
//   GET  /api/admin/loans/:id
//   POST /api/admin/loans/:id/status          { status, userNote?, adminNote? }
import { Router, type Request } from "express";
import { randomInt } from "node:crypto";
import { db, loanApplicationsTable, usersTable, auditLogsTable, type LoanApplication } from "@workspace/db";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { sendEmail } from "@workspace/email";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { HttpError } from "../lib/money";
import { generateId } from "../lib/id";
import { featureEnabled } from "../lib/features";

export const LOAN_TYPES = ["PERSONAL", "BUSINESS"] as const;
const OPEN = ["SUBMITTED", "IN_REVIEW", "CONTACTED"];
const STATUSES = ["SUBMITTED", "IN_REVIEW", "CONTACTED", "APPROVED", "DECLINED", "WITHDRAWN"];
const LIMITS = { PERSONAL: { min: 50_000, max: 1_000_000 }, BUSINESS: { min: 500_000, max: 10_000_000 } } as const;
export const EMPLOYMENT = ["EMPLOYED", "SELF_EMPLOYED", "BUSINESS_OWNER", "STUDENT", "UNEMPLOYED", "RETIRED"];
export const INCOME_BANDS = ["UNDER_1K", "1K_3K", "3K_5K", "5K_10K", "OVER_10K"];
export const REVENUE_BANDS = ["UNDER_5K", "5K_20K", "20K_50K", "50K_100K", "OVER_100K"];
export const BUSINESS_YEARS = ["UNDER_1", "1_3", "3_5", "OVER_5"];
const MAX_OPEN = 2;

const text = (raw: unknown, field: string, max: number, min = 1): string => {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value.length < min) throw new HttpError(400, `${field} is required`);
  if (value.length > max) throw new HttpError(400, `${field} is too long (${max} characters at most)`);
  return value;
};
const optText = (raw: unknown, field: string, max: number): string | null => {
  const value = typeof raw === "string" ? raw.trim() : "";
  return value ? text(value, field, max) : null;
};
const oneOf = (raw: unknown, field: string, list: readonly string[], required = true): string | null => {
  const v = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  if (!v) { if (required) throw new HttpError(400, `${field} is required`); return null; }
  if (!list.includes(v)) throw new HttpError(400, `${field} isn't one of the options`);
  return v;
};
const money = (v: string) => `$${Number(v).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const base = (req: Request) => (process.env["APP_BASE_URL"] || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");

function map(l: LoanApplication, admin = false) {
  return {
    id: l.id,
    reference: l.reference,
    loanType: l.loanType,
    amount: l.amount,
    currency: l.currency,
    termMonths: l.termMonths,
    purpose: l.purpose,
    employmentStatus: l.employmentStatus,
    monthlyIncomeBand: l.monthlyIncomeBand,
    businessName: l.businessName,
    businessRegistration: l.businessRegistration,
    businessYears: l.businessYears,
    monthlyRevenueBand: l.monthlyRevenueBand,
    contactPhone: l.contactPhone,
    preferredContact: l.preferredContact,
    status: l.status,
    userNote: l.userNote,
    ...(admin ? { adminNote: l.adminNote, reviewedAt: l.reviewedAt?.toISOString() ?? null } : {}),
    termsAcceptedAt: l.termsAcceptedAt.toISOString(),
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  };
}

async function newReference() {
  for (let i = 0; i < 10; i++) {
    const ref = `LN-${randomInt(100000, 1000000)}`;
    const [hit] = await db.select({ id: loanApplicationsTable.id }).from(loanApplicationsTable).where(eq(loanApplicationsTable.reference, ref)).limit(1);
    if (!hit) return ref;
  }
  throw new HttpError(500, "Couldn't make a reference; please try again");
}

// ── Users ───────────────────────────────────────────────────────────────────
export const loansRouter = Router();
loansRouter.use(requireAuth);

loansRouter.post("/applications", async (req, res) => {
  // Switched off by an admin: no new applications. Existing ones stay viewable.
  if (!(await featureEnabled("loans"))) throw new HttpError(403, "Loan applications aren't available right now");
  const b = (req.body ?? {}) as Record<string, unknown>;
  if (b["acceptTerms"] !== true) throw new HttpError(400, "Please accept the loan application terms");
  const loanType = oneOf(b["loanType"], "Loan type", LOAN_TYPES) as "PERSONAL" | "BUSINESS";
  const rawAmount = String(b["amount"] ?? "").trim().replace(/,/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(rawAmount)) throw new HttpError(400, "Enter the amount in dollars, e.g. 5000");
  const { min, max } = LIMITS[loanType];
  if (Number(rawAmount) < min || Number(rawAmount) > max) {
    throw new HttpError(400, `${loanType === "BUSINESS" ? "Business" : "Personal"} loans are between ${money(String(min))} and ${money(String(max))}`);
  }
  const termMonths = Number(b["termMonths"]);
  if (!Number.isInteger(termMonths) || termMonths < 1 || termMonths > 120) throw new HttpError(400, "Choose a repayment period between 1 and 120 months");
  const purpose = text(b["purpose"], "What the loan is for", 1000, 10);
  // Email or a phone call. (WHATSAPP stays valid in the database for older applications.)
  const preferredContact = oneOf(b["preferredContact"] ?? "EMAIL", "How we should contact you", ["EMAIL", "PHONE"])!;
  const contactPhone = optText(b["contactPhone"], "Phone number", 30);
  if (contactPhone && !/^\+?[\d\s()-]{7,30}$/.test(contactPhone)) throw new HttpError(400, "That phone number doesn't look right");
  if (preferredContact !== "EMAIL" && !contactPhone) throw new HttpError(400, "Add a phone number so we can call you");

  let personal = { employmentStatus: null as string | null, monthlyIncomeBand: null as string | null };
  let business = { businessName: null as string | null, businessRegistration: null as string | null, businessYears: null as string | null, monthlyRevenueBand: null as string | null };
  if (loanType === "PERSONAL") {
    personal = {
      employmentStatus: oneOf(b["employmentStatus"], "Employment status", EMPLOYMENT),
      monthlyIncomeBand: oneOf(b["monthlyIncomeBand"], "Monthly income", INCOME_BANDS),
    };
  } else {
    business = {
      businessName: text(b["businessName"], "Business name", 160),
      businessRegistration: optText(b["businessRegistration"], "Registration number", 60),
      businessYears: oneOf(b["businessYears"], "How long the business has run", BUSINESS_YEARS),
      monthlyRevenueBand: oneOf(b["monthlyRevenueBand"], "Monthly revenue", REVENUE_BANDS),
    };
  }

  const [{ n }] = (await db.select({ n: sql<number>`count(*)::int` }).from(loanApplicationsTable)
    .where(and(eq(loanApplicationsTable.userId, req.user!.userId), inArray(loanApplicationsTable.status, OPEN)))) as [{ n: number }];
  if (n >= MAX_OPEN) throw new HttpError(409, `You already have ${n} applications being reviewed. We'll be in touch before you apply again.`);

  const [row] = await db.insert(loanApplicationsTable).values({
    id: generateId("loan"), reference: await newReference(), userId: req.user!.userId,
    loanType, amount: rawAmount, currency: "USD", termMonths, purpose, preferredContact, contactPhone,
    ...personal, ...business, termsAcceptedAt: new Date(),
  }).returning();

  void (async () => {
    try {
      const [me] = await db.select({ email: usersTable.email, firstName: usersTable.firstName, lastName: usersTable.lastName }).from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
      const admins = await db.select({ email: usersTable.email }).from(usersTable)
        .where(and(inArray(usersTable.role, ["ADMIN", "SUPER_ADMIN"]), eq(usersTable.isActive, true)));
      for (const a of admins) {
        await sendEmail("loanApplicationAdmin", a.email, {
          reference: row!.reference, userName: `${me?.firstName ?? ""} ${me?.lastName ?? ""}`.trim(), userEmail: me?.email ?? "",
          loanType, amount: money(rawAmount), termMonths, adminUrl: `${base(req)}/admin/loans/${row!.id}`,
        });
      }
    } catch (err) { req.log.warn({ err }, "Loan application email not sent"); }
  })();
  res.status(201).json(map(row!));
});

loansRouter.get("/applications", async (req, res) => {
  const rows = await db.select().from(loanApplicationsTable).where(eq(loanApplicationsTable.userId, req.user!.userId))
    .orderBy(desc(loanApplicationsTable.createdAt)).limit(50);
  res.json({ applications: rows.map((r) => map(r)) });
});

async function mine(req: Request) {
  const [l] = await db.select().from(loanApplicationsTable)
    .where(and(eq(loanApplicationsTable.id, req.params["id"] as string), eq(loanApplicationsTable.userId, req.user!.userId))).limit(1);
  if (!l) throw new HttpError(404, "Application not found");
  return l;
}

loansRouter.get("/applications/:id", async (req, res) => {
  res.json(map(await mine(req)));
});

loansRouter.post("/applications/:id/withdraw", async (req, res) => {
  const l = await mine(req);
  if (!OPEN.includes(l.status)) throw new HttpError(409, "This application can no longer be withdrawn");
  const [row] = await db.update(loanApplicationsTable).set({ status: "WITHDRAWN" })
    .where(and(eq(loanApplicationsTable.id, l.id), inArray(loanApplicationsTable.status, OPEN))).returning();
  if (!row) throw new HttpError(409, "This application can no longer be withdrawn");
  res.json(map(row));
});

// ── Admins ──────────────────────────────────────────────────────────────────
export const adminLoansRouter = Router();
adminLoansRouter.use(requireAuth, requireAdmin);

adminLoansRouter.get("/", async (req, res) => {
  const filter = String(req.query["status"] ?? "open").toUpperCase();
  const where = filter === "ALL" ? undefined : filter === "OPEN" ? inArray(loanApplicationsTable.status, OPEN) : eq(loanApplicationsTable.status, filter);
  const rows = await db.select({ l: loanApplicationsTable, email: usersTable.email, firstName: usersTable.firstName, lastName: usersTable.lastName, kycStatus: usersTable.kycStatus })
    .from(loanApplicationsTable).innerJoin(usersTable, eq(usersTable.id, loanApplicationsTable.userId))
    .where(where).orderBy(desc(loanApplicationsTable.createdAt)).limit(300);
  const { rows: counts } = await db.execute(sql`select status, count(*)::int as n from loan_applications group by status`);
  res.json({
    applications: rows.map((r) => ({ ...map(r.l, true), user: { id: r.l.userId, email: r.email, name: `${r.firstName} ${r.lastName}`.trim(), kycStatus: r.kycStatus } })),
    counts: Object.fromEntries((counts as { status: string; n: number }[]).map((c) => [c.status, c.n])),
  });
});

async function loadAdmin(id: string) {
  const [r] = await db.select({ l: loanApplicationsTable, email: usersTable.email, firstName: usersTable.firstName, lastName: usersTable.lastName, kycStatus: usersTable.kycStatus, phone: usersTable.phoneNumber })
    .from(loanApplicationsTable).innerJoin(usersTable, eq(usersTable.id, loanApplicationsTable.userId))
    .where(eq(loanApplicationsTable.id, id)).limit(1);
  if (!r) throw new HttpError(404, "Application not found");
  return r;
}

adminLoansRouter.get("/:id", async (req, res) => {
  const r = await loadAdmin(req.params.id);
  const history = await db.select().from(auditLogsTable)
    .where(and(eq(auditLogsTable.targetType, "loan_application"), eq(auditLogsTable.targetId, r.l.id)))
    .orderBy(desc(auditLogsTable.createdAt)).limit(50);
  res.json({
    ...map(r.l, true),
    user: { id: r.l.userId, email: r.email, name: `${r.firstName} ${r.lastName}`.trim(), kycStatus: r.kycStatus, phone: r.phone ?? null },
    history: history.map((h) => ({ action: h.action, at: h.createdAt.toISOString(), before: h.beforeState, after: h.afterState })),
  });
});

adminLoansRouter.post("/:id/status", async (req, res) => {
  const r = await loadAdmin(req.params.id);
  const status = oneOf(req.body?.status, "Status", STATUSES.filter((s) => s !== "WITHDRAWN" && s !== "SUBMITTED"))!;
  if (r.l.status === "WITHDRAWN") throw new HttpError(409, "The applicant withdrew this application");
  const userNote = optText(req.body?.userNote, "Message to the applicant", 1000);
  const adminNote = optText(req.body?.adminNote, "Internal note", 2000);
  if (status === "DECLINED" && !userNote) throw new HttpError(400, "Tell the applicant briefly why it was declined");
  const row = await db.transaction(async (tx) => {
    const [updated] = await tx.update(loanApplicationsTable).set({
      status, userNote: userNote ?? r.l.userNote, adminNote: adminNote ?? r.l.adminNote,
      reviewedBy: req.user!.userId, reviewedAt: new Date(),
    }).where(eq(loanApplicationsTable.id, r.l.id)).returning();
    await tx.insert(auditLogsTable).values({
      id: generateId("aud"), adminId: req.user!.userId, action: "LOAN_STATUS", targetType: "loan_application", targetId: r.l.id,
      ipAddress: req.ip ?? "", userAgent: req.headers["user-agent"] ?? null,
      beforeState: { status: r.l.status }, afterState: { status, userNote, adminNote },
    });
    return updated!;
  });
  if (status !== r.l.status) {
    void sendEmail("loanStatusUser", r.email, {
      userName: r.firstName ?? "", reference: row.reference, amount: money(row.amount), status, note: userNote,
      url: `${base(req)}/loans/${row.id}`,
    }).catch((err: unknown) => req.log.warn({ err }, "Loan status email not sent"));
  }
  res.json(map(row, true));
});
