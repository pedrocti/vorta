import { Router } from "express";
import {
  db,
  merchantDepositsTable,
  depositConversionsTable,
  usersTable,
  auditLogsTable,
} from "@workspace/db";
import { and, desc, eq, inArray } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { HttpError, creditWallet, writeLedger, type Tx } from "../lib/money";
import { parseConversion, calculateUsdCredit, getUsdWallet } from "../lib/usd";
import { generateId } from "../lib/id";
import { sendEmail } from "@workspace/email";
import { mapMerchantDeposit, text, OPEN_STATUSES } from "./merchantDeposits";

const router = Router();
router.use(requireAuth, requireAdmin);

const DECIDABLE = ["INSTRUCTIONS_SENT", "PAID"] as const;

async function audit(tx: Tx, adminId: string, action: string, targetId: string, ip: string, ua: string | undefined, before: unknown, after: unknown) {
  await tx.insert(auditLogsTable).values({
    id: generateId("aud"),
    adminId,
    action,
    targetType: "merchant_deposit",
    targetId,
    ipAddress: ip,
    userAgent: ua ?? null,
    beforeState: before ?? null,
    afterState: after ?? null,
  });
}

async function lock(tx: Tx, id: string) {
  const [row] = await tx.select().from(merchantDepositsTable).where(eq(merchantDepositsTable.id, id)).for("update");
  if (!row) throw new HttpError(404, "Merchant deposit not found");
  return row;
}

function refuseUnless(row: typeof merchantDepositsTable.$inferSelect, allowed: readonly string[], action: string) {
  if (!allowed.includes(row.status)) {
    throw new HttpError(409, `Cannot ${action} a merchant deposit that is ${row.status.toLowerCase().replace(/_/g, " ")}`);
  }
}

async function userOf(userId: string) {
  const [user] = await db
    .select({ firstName: usersTable.firstName, lastName: usersTable.lastName, email: usersTable.email })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  return user;
}

// GET /api/admin/merchant-deposits?status=open|all|<STATUS>
router.get("/", async (req, res) => {
  const filter = (req.query["status"] as string | undefined) ?? "open";
  const statuses = filter === "all" ? null : filter === "open" ? [...OPEN_STATUSES] : [filter.toUpperCase()];
  const rows = await db
    .select({ d: merchantDepositsTable, email: usersTable.email, firstName: usersTable.firstName, lastName: usersTable.lastName })
    .from(merchantDepositsTable)
    .innerJoin(usersTable, eq(usersTable.id, merchantDepositsTable.userId))
    .where(statuses ? inArray(merchantDepositsTable.status, statuses) : undefined)
    .orderBy(desc(merchantDepositsTable.updatedAt))
    .limit(200);
  res.json(rows.map((r) => ({ ...mapMerchantDeposit(r.d), userEmail: r.email, userName: `${r.firstName} ${r.lastName}`.trim() })));
});

// GET /api/admin/merchant-deposits/:id
router.get("/:id", async (req, res) => {
  const [r] = await db
    .select({ d: merchantDepositsTable, email: usersTable.email, firstName: usersTable.firstName, lastName: usersTable.lastName })
    .from(merchantDepositsTable)
    .innerJoin(usersTable, eq(usersTable.id, merchantDepositsTable.userId))
    .where(eq(merchantDepositsTable.id, req.params["id"] as string))
    .limit(1);
  if (!r) throw new HttpError(404, "Merchant deposit not found");
  const [conversion] = r.d.transactionId
    ? await db.select().from(depositConversionsTable).where(eq(depositConversionsTable.transactionId, r.d.transactionId)).limit(1)
    : [];
  res.json({
    ...mapMerchantDeposit(r.d),
    userEmail: r.email,
    userName: `${r.firstName} ${r.lastName}`.trim(),
    conversion: conversion
      ? {
          originalAmount: conversion.originalAmount,
          method: conversion.method,
          usdRate: conversion.usdRate,
          rateSource: conversion.rateSource,
          usdCredit: conversion.usdCredit,
          approvedAt: conversion.approvedAt.toISOString(),
        }
      : null,
  });
});

// POST /api/admin/merchant-deposits/:id/instructions — send (or correct) the merchant details
router.post("/:id/instructions", async (req, res) => {
  const id = req.params["id"] as string;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const merchantName = text(body["merchantName"], "Merchant name", 120, true)!;
  const merchantDetails = text(body["merchantDetails"], "Merchant details", 2000, true)!;
  const instructions = text(body["instructions"], "Instructions", 4000, true)!;

  const row = await db.transaction(async (tx) => {
    const before = await lock(tx, id);
    refuseUnless(before, ["REQUESTED", "INSTRUCTIONS_SENT"], "send instructions for");
    const [after] = await tx
      .update(merchantDepositsTable)
      .set({ status: "INSTRUCTIONS_SENT", merchantName, merchantDetails, instructions, instructionsBy: req.user!.userId, instructionsAt: new Date() })
      .where(eq(merchantDepositsTable.id, id))
      .returning();
    await audit(tx, req.user!.userId, "MERCHANT_DEPOSIT_INSTRUCTIONS", id, req.ip || "unknown", req.headers["user-agent"],
      { status: before.status, merchantName: before.merchantName }, { status: "INSTRUCTIONS_SENT", merchantName });
    return after!;
  });

  void (async () => {
    try {
      const user = await userOf(row.userId);
      if (!user) return;
      await sendEmail("merchantDepositInstructionsUser", user.email, {
        userName: user.firstName,
        amount: row.requestedAmount,
        currency: row.currency,
        merchantName,
        merchantDetails,
        instructions,
        depositUrl: `${process.env["APP_BASE_URL"] ?? ""}/deposit/merchant/${row.id}`,
      }, req.log);
    } catch (err) {
      req.log.error({ err, merchantDepositId: id }, "Failed to send merchant instructions email");
    }
  })();

  res.json(mapMerchantDeposit(row));
});

// POST /api/admin/merchant-deposits/:id/preview — the USD credit approval would make; writes nothing
router.post("/:id/preview", async (req, res) => {
  const input = parseConversion((req.body ?? {}) as Record<string, unknown>);
  const [row] = await db.select().from(merchantDepositsTable).where(eq(merchantDepositsTable.id, req.params["id"] as string)).limit(1);
  if (!row) throw new HttpError(404, "Merchant deposit not found");
  refuseUnless(row, DECIDABLE, "approve");
  const usdCredit = await calculateUsdCredit(db, input);
  res.json({ usdCredit, method: input.method, originalAmount: input.originalAmount, usdRate: input.usdRate, asset: row.currency, network: "MERCHANT" });
});

// POST /api/admin/merchant-deposits/:id/approve — credit USD for a verified merchant payment.
// Merchant deposits are new and always credit the user's USD wallet.
router.post("/:id/approve", async (req, res) => {
  const id = req.params["id"] as string;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const input = parseConversion(body);
  const note = text(body["note"], "Note", 500, false);

  const result = await db.transaction(async (tx) => {
    const row = await lock(tx, id);
    refuseUnless(row, DECIDABLE, "approve");
    const usdCredit = await calculateUsdCredit(tx, input);
    const wallet = await getUsdWallet(tx, row.userId);
    const balances = await creditWallet(tx, wallet.id, usdCredit);
    const conversion = {
      originalAsset: row.currency,
      originalNetwork: "MERCHANT",
      originalAmount: input.originalAmount,
      method: input.method,
      usdRate: input.usdRate,
      rateSource: input.rateSource,
      usdCredit,
    };
    const transactionId = await writeLedger(tx, {
      userId: row.userId,
      walletId: wallet.id,
      type: "DEPOSIT",
      amount: usdCredit,
      currency: "USD",
      ...balances,
      description: `Merchant deposit · ${input.originalAmount} ${row.currency} → $${usdCredit}`,
      metadata: { merchantDepositId: id, merchantName: row.merchantName, paymentReference: row.paymentReference, conversion },
    });
    await tx.insert(depositConversionsTable).values({
      id: generateId("dcv"),
      transactionId,
      userId: row.userId,
      depositSessionId: null,
      ...conversion,
      approvedBy: req.user!.userId,
      note,
    });
    await tx
      .update(merchantDepositsTable)
      .set({ status: "APPROVED", transactionId, decidedBy: req.user!.userId, decidedAt: new Date() })
      .where(eq(merchantDepositsTable.id, id));
    await audit(tx, req.user!.userId, "APPROVE_MERCHANT_DEPOSIT", id, req.ip || "unknown", req.headers["user-agent"],
      { status: row.status }, { status: "APPROVED", transactionId, ...conversion, note });
    return { userId: row.userId, conversion };
  });

  void (async () => {
    try {
      const user = await userOf(result.userId);
      if (!user) return;
      const c = result.conversion;
      await sendEmail("depositApprovedUser", user.email, {
        userName: user.firstName,
        amount: c.usdCredit,
        creditedCurrency: "USD",
        asset: c.originalAsset,
        network: "Merchant deposit",
        originalAmount: c.originalAmount,
        usdRate: c.usdRate,
        dashboardUrl: `${process.env["APP_BASE_URL"] ?? ""}/dashboard`,
        note,
      }, req.log);
    } catch (err) {
      req.log.error({ err, merchantDepositId: id }, "Failed to send merchant deposit approval email");
    }
  })();

  res.json({ success: true, usdCredit: result.conversion.usdCredit });
});

// POST /api/admin/merchant-deposits/:id/reject
router.post("/:id/reject", async (req, res) => {
  const id = req.params["id"] as string;
  const reason = text((req.body ?? {})["reason"], "Reason", 1000, true)!;
  const row = await db.transaction(async (tx) => {
    const before = await lock(tx, id);
    refuseUnless(before, OPEN_STATUSES, "reject");
    const [after] = await tx
      .update(merchantDepositsTable)
      .set({ status: "REJECTED", rejectionReason: reason, decidedBy: req.user!.userId, decidedAt: new Date() })
      .where(eq(merchantDepositsTable.id, id))
      .returning();
    await audit(tx, req.user!.userId, "REJECT_MERCHANT_DEPOSIT", id, req.ip || "unknown", req.headers["user-agent"],
      { status: before.status }, { status: "REJECTED", reason });
    return after!;
  });

  void (async () => {
    try {
      const user = await userOf(row.userId);
      if (!user) return;
      await sendEmail("depositRejectedUser", user.email, {
        userName: user.firstName,
        asset: row.currency,
        network: "Merchant deposit",
        reason,
        supportUrl: `${process.env["APP_BASE_URL"] ?? ""}/profile`,
      }, req.log);
    } catch (err) {
      req.log.error({ err, merchantDepositId: id }, "Failed to send merchant deposit rejection email");
    }
  })();

  res.json(mapMerchantDeposit(row));
});

export default router;
