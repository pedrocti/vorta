import { Router } from "express";
import { db, merchantDepositsTable, usersTable } from "@workspace/db";
import { and, desc, eq, inArray, count } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { HttpError } from "../lib/money";
import { generateId } from "../lib/id";
import { sendEmail } from "@workspace/email";
import { appBaseUrl } from "../lib/appUrl";

const router = Router();

export const OPEN_STATUSES = ["REQUESTED", "INSTRUCTIONS_SENT", "PAID"] as const;
const MAX_OPEN_PER_USER = 3;

export function mapMerchantDeposit(d: typeof merchantDepositsTable.$inferSelect) {
  return {
    id: d.id,
    userId: d.userId,
    status: d.status,
    requestedAmount: d.requestedAmount,
    currency: d.currency,
    userNote: d.userNote,
    merchantName: d.merchantName,
    merchantDetails: d.merchantDetails,
    instructions: d.instructions,
    instructionsAt: d.instructionsAt?.toISOString() ?? null,
    paymentReference: d.paymentReference,
    paymentNote: d.paymentNote,
    paidAt: d.paidAt?.toISOString() ?? null,
    transactionId: d.transactionId,
    decidedAt: d.decidedAt?.toISOString() ?? null,
    rejectionReason: d.rejectionReason,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

// Plain text from the body: trimmed, length-capped, required or optional.
export function text(raw: unknown, field: string, max: number, required: boolean): string | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) {
    if (required) throw new HttpError(400, `${field} is required`);
    return null;
  }
  if (value.length > max) throw new HttpError(400, `${field} is too long (${max} characters at most)`);
  return value;
}

function amount(raw: unknown): string {
  const value = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value) || !/[1-9]/.test(value)) {
    throw new HttpError(400, "Amount must be a positive number with at most 2 decimals, like 250.00");
  }
  return value;
}

// Currencies a user may pay a merchant in. NGN is deliberately not offered.
export const MERCHANT_CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "GHS", "KES", "ZAR"] as const;

function currency(raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  if (!(MERCHANT_CURRENCIES as readonly string[]).includes(value)) {
    throw new HttpError(400, `Currency must be one of ${MERCHANT_CURRENCIES.join(", ")}`);
  }
  return value;
}

async function notifyAdmins(
  event: "REQUESTED" | "PAID",
  d: typeof merchantDepositsTable.$inferSelect,
  log: Parameters<typeof sendEmail>[3],
) {
  try {
    const admins = await db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(and(inArray(usersTable.role, ["ADMIN", "SUPER_ADMIN"]), eq(usersTable.isActive, true)));
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, d.userId)).limit(1);
    const adminUrl = `${appBaseUrl()}/admin/merchant-deposits/${d.id}`;
    for (const admin of admins) {
      await sendEmail(
        "merchantDepositAdmin",
        admin.email,
        {
          event,
          userName: user ? `${user.firstName} ${user.lastName}`.trim() : "",
          userEmail: user?.email ?? "",
          amount: d.requestedAmount,
          currency: d.currency,
          paymentReference: d.paymentReference,
          note: event === "PAID" ? d.paymentNote : d.userNote,
          adminUrl,
        },
        log,
      );
    }
  } catch (err) {
    log?.error({ err, merchantDepositId: d.id }, "Failed to notify admins about a merchant deposit");
  }
}

async function own(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(merchantDepositsTable)
    .where(and(eq(merchantDepositsTable.id, id), eq(merchantDepositsTable.userId, userId)))
    .limit(1);
  if (!row) throw new HttpError(404, "Merchant deposit not found");
  return row;
}

// Moves a request from one of `from` to a new status in one statement, so two
// clicks or a race with the admin can never both succeed.
async function transition(
  userId: string,
  id: string,
  from: readonly string[],
  set: Partial<typeof merchantDepositsTable.$inferInsert>,
  refusal: string,
) {
  const [row] = await db
    .update(merchantDepositsTable)
    .set(set)
    .where(and(
      eq(merchantDepositsTable.id, id),
      eq(merchantDepositsTable.userId, userId),
      inArray(merchantDepositsTable.status, [...from]),
    ))
    .returning();
  if (!row) {
    await own(userId, id); // 404 if it isn't theirs
    throw new HttpError(409, refusal);
  }
  return row;
}

// POST /api/merchant-deposits — ask to deposit through a merchant
router.post("/", requireAuth, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const requestedAmount = amount(body["amount"]);
  const cur = currency(body["currency"]);
  const userNote = text(body["note"], "Note", 500, false);
  const userId = req.user!.userId;

  const [{ open }] = await db
    .select({ open: count() })
    .from(merchantDepositsTable)
    .where(and(eq(merchantDepositsTable.userId, userId), inArray(merchantDepositsTable.status, [...OPEN_STATUSES])));
  if (Number(open) >= MAX_OPEN_PER_USER) {
    throw new HttpError(400, `You already have ${MAX_OPEN_PER_USER} merchant deposits in progress. Finish or cancel one first.`);
  }

  const [row] = await db
    .insert(merchantDepositsTable)
    .values({ id: generateId("mdp"), userId, requestedAmount, currency: cur, userNote, status: "REQUESTED" })
    .returning();

  void notifyAdmins("REQUESTED", row!, req.log);
  res.status(201).json(mapMerchantDeposit(row!));
});

// GET /api/merchant-deposits — the user's own requests, newest first
router.get("/", requireAuth, async (req, res) => {
  const rows = await db
    .select()
    .from(merchantDepositsTable)
    .where(eq(merchantDepositsTable.userId, req.user!.userId))
    .orderBy(desc(merchantDepositsTable.createdAt))
    .limit(50);
  res.json(rows.map(mapMerchantDeposit));
});

// GET /api/merchant-deposits/:id
router.get("/:id", requireAuth, async (req, res) => {
  res.json(mapMerchantDeposit(await own(req.user!.userId, req.params["id"] as string)));
});

// POST /api/merchant-deposits/:id/paid — the user says they have paid the merchant
router.post("/:id/paid", requireAuth, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const paymentReference = text(body["paymentReference"], "Payment reference", 200, true)!;
  const paymentNote = text(body["note"], "Note", 500, false);
  const row = await transition(
    req.user!.userId,
    req.params["id"] as string,
    ["INSTRUCTIONS_SENT"],
    { status: "PAID", paymentReference, paymentNote, paidAt: new Date() },
    "This deposit can only be marked as paid after the merchant instructions arrive, and only once.",
  );
  void notifyAdmins("PAID", row, req.log);
  res.json(mapMerchantDeposit(row));
});

// POST /api/merchant-deposits/:id/cancel — before paying
router.post("/:id/cancel", requireAuth, async (req, res) => {
  const row = await transition(
    req.user!.userId,
    req.params["id"] as string,
    ["REQUESTED", "INSTRUCTIONS_SENT"],
    { status: "CANCELLED", decidedAt: new Date() },
    "This deposit can't be cancelled any more. If you have paid, contact support.",
  );
  res.json(mapMerchantDeposit(row));
});

export default router;
