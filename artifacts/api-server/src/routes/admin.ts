import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import {
  usersTable,
  walletsTable,
  transactionsTable,
  passwordResetTokensTable,
  kycDocumentsTable,
  kycProfilesTable,
  conciergeRequestsTable,
  conciergeMessagesTable,
  investPartnersTable,
  transferRequestsTable,
  cardApplicationsTable,
  auditLogsTable,
  depositWalletsTable,
  depositSessionsTable,
  smtpSettingsTable,
  feeScheduleTable,
  withdrawalsTable,
  depositConversionsTable,
} from "@workspace/db";
import {  eq, and, desc, like, sql, or, isNull, ne, inArray, asc} from "drizzle-orm";
import { decryptTaxId, maskTaxId } from "@workspace/kyc-crypto";
import { requireAuth } from "../middlewares/requireAuth";
import { requireAdmin } from "../middlewares/requireAuth";
import { mapWallet, mapTransaction } from "./wallets";
import { mapKycDocument } from "./kyc";
import { mapRequest as mapConciergeRequest, mapMessage as mapConciergeMessage, formatConcierge } from "./concierge";
import { mapPartner as mapInvestPartner } from "./invest";
import { mapTransfer, VALID_CURRENCIES, WalletCurrency } from "./transfers";
import { mapCard } from "./cards";
import { mapUser, createUserWallets } from "./auth";
import { hashPassword } from "../lib/auth";
import { randomBytes } from "node:crypto";
import { generateId } from "../lib/id";
import { HttpError, creditWallet, writeLedger, type Tx } from "../lib/money";
import { usdAccountingOn, parseConversion, calculateUsdCredit, getUsdWallet, formatUsd } from "../lib/usd";
import { sendEmail, encrypt, invalidateMailerCache, getMailer } from "@workspace/email";
import { appBaseUrl } from "../lib/appUrl";


const router = Router();

router.use(requireAuth, requireAdmin);

async function logAudit(
  adminId: string,
  action: string,
  targetType: string,
  targetId: string,
  ipAddress: string,
  userAgent?: string,
  beforeState?: unknown,
  afterState?: unknown
) {
  await auditTx(db, adminId, action, targetType, targetId, ipAddress, userAgent, beforeState, afterState);
}

// Money routes call this with their database transaction, so the balance change
// and its audit row are committed together or not at all.
async function auditTx(
  exec: Tx | typeof db,
  adminId: string,
  action: string,
  targetType: string,
  targetId: string,
  ipAddress: string,
  userAgent?: string,
  beforeState?: unknown,
  afterState?: unknown
) {
  await exec.insert(auditLogsTable).values({
    id: generateId("aud"),
    adminId,
    action,
    targetType,
    targetId,
    ipAddress,
    userAgent: userAgent ?? null,
    beforeState: beforeState ?? null,
    afterState: afterState ?? null,
  });
}

// GET /api/admin/stats
router.get("/stats", async (req, res) => {
  const [totalUsersResult] = await db.select({ count: sql<number>`count(*)` }).from(usersTable);
  const [pendingKycResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(kycDocumentsTable)
    .where(eq(kycDocumentsTable.status, "PENDING"));
  const [pendingWithdrawalsResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(transactionsTable)
    .where(and(eq(transactionsTable.type, "WITHDRAWAL"), eq(transactionsTable.status, "PENDING")));

  // Balances held per currency. The headline total is USD once USD accounting is
  // on (USDT until then); the breakdown shows what is left in other currencies.
  const aumByCurrency = await db
    .select({
      currency: walletsTable.currency,
      balance: sql<string>`COALESCE(SUM(${walletsTable.balance}), 0)::text`,
      lockedBalance: sql<string>`COALESCE(SUM(${walletsTable.lockedBalance}), 0)::text`,
    })
    .from(walletsTable)
    .groupBy(walletsTable.currency)
    .orderBy(walletsTable.currency);
  const headlineCurrency = usdAccountingOn() ? "USD" : "USDT";
  const aumResult = { total: aumByCurrency.find((r) => r.currency === headlineCurrency)?.balance ?? "0" };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [newUsersTodayResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(usersTable)
    .where(sql`created_at >= ${today}`);

  const [activeUsersResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(usersTable)
    .where(and(eq(usersTable.isActive, true), eq(usersTable.isSuspended, false)));

  res.json({
    totalUsers: Number(totalUsersResult?.count ?? 0),
    pendingKyc: Number(pendingKycResult?.count ?? 0),
    pendingWithdrawals: Number(pendingWithdrawalsResult?.count ?? 0),
    totalAum: aumResult?.total ?? "0",
    totalAumCurrency: headlineCurrency,
    aumByCurrency,
    newUsersToday: Number(newUsersTodayResult?.count ?? 0),
    activeUsers: Number(activeUsersResult?.count ?? 0),
  });
});

// GET /api/admin/users
router.get("/users", async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(100, parseInt(req.query.limit as string) || 20);
  const offset = (page - 1) * limit;
  const { search, role, kycStatus } = req.query;

  const conditions = [];
  if (search) {
    const s = `%${search}%`;
    conditions.push(
      or(
        like(usersTable.email, s),
        like(usersTable.username, s),
        like(usersTable.firstName, s),
        like(usersTable.lastName, s)
      )
    );
  }
  if (role) conditions.push(eq(usersTable.role, role as typeof usersTable.$inferSelect["role"]));
  if (kycStatus) conditions.push(eq(usersTable.kycStatus, kycStatus as typeof usersTable.$inferSelect["kycStatus"]));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(usersTable)
    .where(whereClause);

  const users = await db
    .select()
    .from(usersTable)
    .where(whereClause)
    .orderBy(desc(usersTable.createdAt))
    .limit(limit)
    .offset(offset);

  res.json({
    users: users.map(mapUser),
    total: Number(countResult?.count ?? 0),
    page,
    limit,
  });
});

// GET /api/admin/users/:id
router.get("/users/:id", async (req, res) => {
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, req.params.id))
    .limit(1);

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const wallets = await db.select().from(walletsTable).where(eq(walletsTable.userId, user.id));
  const recentTransactions = await db
    .select()
    .from(transactionsTable)
    .where(eq(transactionsTable.userId, user.id))
    .orderBy(desc(transactionsTable.createdAt))
    .limit(10);

  res.json({
    user: mapUser(user),
    wallets: wallets.map(mapWallet),
    recentTransactions: recentTransactions.map(mapTransaction),
  });
});

// POST /api/admin/users/:id/suspend
router.post("/users/:id/suspend", async (req, res) => {
  const { suspended, reason } = req.body;
  const adminId = req.user!.userId;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, req.params.id))
    .limit(1);

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const before = { isSuspended: user.isSuspended, suspendedReason: user.suspendedReason };
  await db
    .update(usersTable)
    .set({ isSuspended: suspended, suspendedReason: suspended ? reason : null })
    .where(eq(usersTable.id, req.params.id));

  await logAudit(
    adminId,
    suspended ? "SUSPEND_USER" : "UNSUSPEND_USER",
    "user",
    req.params.id,
    req.ip || "unknown",
    req.headers["user-agent"],
    before,
    { isSuspended: suspended, suspendedReason: suspended ? reason : null }
  );

  res.json({ success: true, message: suspended ? "User suspended" : "User unsuspended" });
});

// GET /api/admin/kyc
router.get("/kyc", async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(100, parseInt(req.query.limit as string) || 20);
  const offset = (page - 1) * limit;
  const { status } = req.query;

  const whereClause = status
    ? eq(kycDocumentsTable.status, status as typeof kycDocumentsTable.$inferSelect["status"])
    : undefined;

  const [countResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(kycDocumentsTable)
    .where(whereClause);

  const docs = await db
    .select()
    .from(kycDocumentsTable)
    .where(whereClause)
    .orderBy(desc(kycDocumentsTable.createdAt))
    .limit(limit)
    .offset(offset);

  res.json({
    documents: docs.map(mapKycDocument),
    total: Number(countResult?.count ?? 0),
    page,
    limit,
  });
});

// POST /api/admin/kyc/:id/review
router.post("/kyc/:id/review", async (req, res) => {
  const { status, reviewNotes } = req.body;
  const adminId = req.user!.userId;

  const [doc] = await db
    .select()
    .from(kycDocumentsTable)
    .where(eq(kycDocumentsTable.id, req.params.id))
    .limit(1);

  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  const [updated] = await db
    .update(kycDocumentsTable)
    .set({
      status,
      reviewedBy: adminId,
      reviewNotes: reviewNotes ?? null,
      reviewedAt: new Date(),
    })
    .where(eq(kycDocumentsTable.id, req.params.id))
    .returning();

  await logAudit(
    adminId,
    `KYC_${status}`,
    "kyc_document",
    req.params.id,
    req.ip || "unknown",
    req.headers["user-agent"],
    { status: doc.status },
    { status, reviewNotes }
  );

  res.json(mapKycDocument(updated));
});

// GET /api/admin/transactions
router.get("/transactions", async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(100, parseInt(req.query.limit as string) || 20);
  const offset = (page - 1) * limit;
  const { userId, status, type } = req.query;

  const conditions = [];
  if (userId) conditions.push(eq(transactionsTable.userId, userId as string));
  if (status) conditions.push(eq(transactionsTable.status, status as typeof transactionsTable.$inferSelect["status"]));
  if (type) conditions.push(eq(transactionsTable.type, type as typeof transactionsTable.$inferSelect["type"]));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(transactionsTable)
    .where(whereClause);

  const transactions = await db
    .select()
    .from(transactionsTable)
    .where(whereClause)
    .orderBy(desc(transactionsTable.createdAt))
    .limit(limit)
    .offset(offset);

  res.json({
    transactions: transactions.map(mapTransaction),
    total: Number(countResult?.count ?? 0),
    page,
    limit,
  });
});

// GET /api/admin/audit-log
router.get("/audit-log", async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(100, parseInt(req.query.limit as string) || 20);
  const offset = (page - 1) * limit;
  const { adminId, action } = req.query;

  const conditions = [];
  if (adminId) conditions.push(eq(auditLogsTable.adminId, adminId as string));
  if (action) conditions.push(like(auditLogsTable.action, `%${action}%`));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ count: sql<number>`count(*)` })
    .from(auditLogsTable)
    .where(whereClause);

  const entries = await db
    .select({
      log: auditLogsTable,
      adminEmail: usersTable.email,
    })
    .from(auditLogsTable)
    .leftJoin(usersTable, eq(auditLogsTable.adminId, usersTable.id))
    .where(whereClause)
    .orderBy(desc(auditLogsTable.createdAt))
    .limit(limit)
    .offset(offset);

  res.json({
    entries: entries.map(({ log, adminEmail }) => ({
      id: log.id,
      adminId: log.adminId,
      adminEmail: adminEmail ?? null,
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      ipAddress: log.ipAddress,
      userAgent: log.userAgent ?? null,
      createdAt: log.createdAt.toISOString(),
    })),
    total: Number(countResult?.count ?? 0),
    page,
    limit,
  });
});

// GET /api/admin/recent-activity
router.get("/recent-activity", async (req, res) => {
  const recentUsers = await db
    .select()
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt))
    .limit(5);

  const recentTxns = await db
    .select()
    .from(transactionsTable)
    .orderBy(desc(transactionsTable.createdAt))
    .limit(5);

  const recentKyc = await db
    .select()
    .from(kycDocumentsTable)
    .orderBy(desc(kycDocumentsTable.createdAt))
    .limit(5);

  const activity = [
    ...recentUsers.map((u) => ({
      id: `user_${u.id}`,
      type: "USER_REGISTERED",
      description: `New user registered: ${u.email}`,
      userId: u.id,
      userEmail: u.email,
      createdAt: u.createdAt.toISOString(),
    })),
    ...recentTxns.map((t) => ({
      id: `tx_${t.id}`,
      type: "TRANSACTION",
      description: `${t.type} of ${t.amount} ${t.currency}`,
      userId: t.userId,
      userEmail: null,
      createdAt: t.createdAt.toISOString(),
    })),
    ...recentKyc.map((k) => ({
      id: `kyc_${k.id}`,
      type: "KYC_SUBMITTED",
      description: `KYC document submitted: ${k.documentType}`,
      userId: k.userId,
      userEmail: null,
      createdAt: k.createdAt.toISOString(),
    })),
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 10);

  res.json(activity);
});


// ============================================================================
// Deposit wallet catalog
// ============================================================================

function mapDepositWallet(w: typeof depositWalletsTable.$inferSelect) {
  return {
    id: w.id,
    asset: w.asset,
    network: w.network,
    address: w.address,
    label: w.label ?? null,
    isActive: w.isActive,
    minDeposit: w.minDeposit,
    confirmationsRequired: w.confirmationsRequired,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  };
}

// GET /api/admin/deposit-wallets
router.get("/deposit-wallets", async (_req, res) => {
  const wallets = await db
    .select()
    .from(depositWalletsTable)
    .orderBy(desc(depositWalletsTable.createdAt));
  res.json(wallets.map(mapDepositWallet));
});

// POST /api/admin/deposit-wallets
router.post("/deposit-wallets", async (req, res) => {
  const { asset, network, address, label, minDeposit, confirmationsRequired, isActive } = req.body as {
    asset?: string;
    network?: string;
    address?: string;
    label?: string | null;
    minDeposit?: string;
    confirmationsRequired?: number;
    isActive?: boolean;
  };

  if (!asset || !network || !address) {
    res.status(400).json({ error: "asset, network, and address are required" });
    return;
  }

  // Duplicate check
  const [existing] = await db
    .select()
    .from(depositWalletsTable)
    .where(and(eq(depositWalletsTable.asset, asset), eq(depositWalletsTable.network, network)))
    .limit(1);
  if (existing) {
    res.status(409).json({ error: "An entry already exists for this asset/network combination" });
    return;
  }

  const id = generateId("dw");
  const [created] = await db
    .insert(depositWalletsTable)
    .values({
      id,
      asset,
      network,
      address,
      label: label ?? null,
      minDeposit: minDeposit ?? "0",
      confirmationsRequired: confirmationsRequired ?? 1,
      isActive: isActive ?? true,
    })
    .returning();

  await logAudit(
    req.user!.userId,
    "CREATE_DEPOSIT_WALLET",
    "deposit_wallet",
    id,
    req.ip || "unknown",
    req.headers["user-agent"],
    null,
    created,
  );

  res.status(201).json(mapDepositWallet(created));
});

// PATCH /api/admin/deposit-wallets/:id
router.patch("/deposit-wallets/:id", async (req, res) => {
  const id = req.params["id"] as string;
  const [existing] = await db.select().from(depositWalletsTable).where(eq(depositWalletsTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Deposit wallet not found" });
    return;
  }

  const { address, label, minDeposit, confirmationsRequired, isActive } = req.body as {
    address?: string;
    label?: string | null;
    minDeposit?: string;
    confirmationsRequired?: number;
    isActive?: boolean;
  };

  const update: Partial<typeof depositWalletsTable.$inferInsert> = {};
  if (address !== undefined) update.address = address;
  if (label !== undefined) update.label = label;
  if (minDeposit !== undefined) update.minDeposit = minDeposit;
  if (confirmationsRequired !== undefined) update.confirmationsRequired = confirmationsRequired;
  if (isActive !== undefined) update.isActive = isActive;

  const [updated] = await db
    .update(depositWalletsTable)
    .set(update)
    .where(eq(depositWalletsTable.id, id))
    .returning();

  await logAudit(
    req.user!.userId,
    "UPDATE_DEPOSIT_WALLET",
    "deposit_wallet",
    id,
    req.ip || "unknown",
    req.headers["user-agent"],
    existing,
    updated,
  );

  res.json(mapDepositWallet(updated));
});

// DELETE /api/admin/deposit-wallets/:id
router.delete("/deposit-wallets/:id", async (req, res) => {
  const id = req.params["id"] as string;
  const [existing] = await db.select().from(depositWalletsTable).where(eq(depositWalletsTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Deposit wallet not found" });
    return;
  }

  // Block deletion if active sessions reference this wallet
  const [activeRef] = await db
    .select({ count: sql<number>`count(*)` })
    .from(depositSessionsTable)
    .where(and(eq(depositSessionsTable.walletId, id), eq(depositSessionsTable.status, "ACTIVE")));
  if (Number(activeRef?.count ?? 0) > 0) {
    res.status(409).json({ error: "Cannot delete: active deposit sessions reference this wallet. Deactivate instead." });
    return;
  }

  await db.delete(depositWalletsTable).where(eq(depositWalletsTable.id, id));

  await logAudit(
    req.user!.userId,
    "DELETE_DEPOSIT_WALLET",
    "deposit_wallet",
    id,
    req.ip || "unknown",
    req.headers["user-agent"],
    existing,
    null,
  );

  res.json({ success: true, message: "Deposit wallet deleted" });
});

// ============================================================================
// Deposit approval queue
// ============================================================================

// GET /api/admin/deposits/pending
router.get("/deposits/pending", async (_req, res) => {
  const rows = await db
    .select({
      tx: transactionsTable,
      session: depositSessionsTable,
      user: usersTable,
    })
    .from(transactionsTable)
    .innerJoin(depositSessionsTable, eq(depositSessionsTable.transactionId, transactionsTable.id))
    .innerJoin(usersTable, eq(usersTable.id, transactionsTable.userId))
    .where(and(eq(transactionsTable.type, "DEPOSIT"), eq(transactionsTable.status, "PENDING")))
    .orderBy(desc(transactionsTable.createdAt));

  res.json(
    rows.map(({ tx, session, user }) => {
      const meta = (tx.metadata as Record<string, unknown> | null) ?? {};
      return {
        transactionId: tx.id,
        userId: user.id,
        userEmail: user.email,
        userName: `${user.firstName} ${user.lastName}`.trim(),
        asset: session.asset,
        network: session.network,
        address: session.address,
        sessionId: session.id,
        userConfirmedAt: (session.userConfirmedAt ?? tx.createdAt).toISOString(),
        txHash: (meta["txHash"] as string | null) ?? null,
        userNote: (meta["userNote"] as string | null) ?? null,
      };
    }),
  );
});

function isValidAmount(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  // At most 8 decimals: a wallet balance has 8, so more would be rounded away
  // (0.000000001 would credit nothing and still close the deposit).
  if (!/^[0-9]+(\.[0-9]{1,8})?$/.test(raw)) return false;
  return /[1-9]/.test(raw);
}

// Each of these locks the record and returns it as it is now. A second request
// for the same record waits here, then sees what the first one did.
async function lockPendingDeposit(tx: Tx, id: string) {
  const [row] = await tx.select().from(transactionsTable).where(eq(transactionsTable.id, id)).for("update");
  if (!row) throw new HttpError(404, "Transaction not found");
  if (row.type !== "DEPOSIT") throw new HttpError(400, "Transaction is not a deposit");
  if (row.status !== "PENDING") throw new HttpError(409, `Deposit already ${row.status.toLowerCase()}`);
  // Admin credits hold money in lockedBalance and are settled by "release".
  if ((row.metadata as Record<string, unknown> | null)?.["pending"]) {
    throw new HttpError(409, "This is a pending admin credit. Release it from Pending credits.");
  }
  return row;
}

async function lockPendingWithdrawal(tx: Tx, id: string) {
  const [row] = await tx.select().from(withdrawalsTable).where(eq(withdrawalsTable.id, id)).for("update");
  if (!row) throw new HttpError(404, "Withdrawal not found");
  if (row.status !== "PENDING") throw new HttpError(409, `Already ${row.status.toLowerCase()}`);
  return row;
}

async function lockConciergeRequest(tx: Tx, id: string) {
  const [row] = await tx.select().from(conciergeRequestsTable).where(eq(conciergeRequestsTable.id, id)).for("update");
  if (!row) throw new HttpError(404, "Request not found");
  return row;
}

async function lockTransfer(tx: Tx, id: string) {
  const [row] = await tx.select().from(transferRequestsTable).where(eq(transferRequestsTable.id, id)).for("update");
  if (!row) throw new HttpError(404, "Not found");
  return row;
}

// The user deposit behind a pending transaction, for conversion. Refuses anything else.
async function pendingUserDeposit(exec: Tx | typeof db, transactionId: string) {
  const [row] = await exec
    .select({ tx: transactionsTable, session: depositSessionsTable })
    .from(transactionsTable)
    .innerJoin(depositSessionsTable, eq(depositSessionsTable.transactionId, transactionsTable.id))
    .where(eq(transactionsTable.id, transactionId))
    .limit(1);
  if (!row) throw new HttpError(404, "Pending user deposit not found");
  if (row.tx.status !== "PENDING") throw new HttpError(409, `Deposit already ${row.tx.status.toLowerCase()}`);
  return row;
}

// POST /api/admin/deposits/:transactionId/preview — the USD credit an approval would
// make, worked out exactly as approval does. Writes nothing.
router.post("/deposits/:transactionId/preview", async (req, res) => {
  if (!usdAccountingOn()) throw new HttpError(409, "USD accounting is switched off");
  const transactionId = req.params["transactionId"] as string;
  const input = parseConversion((req.body ?? {}) as Record<string, unknown>);
  const { session } = await pendingUserDeposit(db, transactionId);
  const usdCredit = await calculateUsdCredit(db, input);
  res.json({
    usdCredit,
    method: input.method,
    originalAmount: input.originalAmount,
    usdRate: input.usdRate,
    asset: session.asset,
    network: session.network,
  });
});

// Approval while USD accounting is on: the verified amount is converted to USD,
// credited to the USD wallet and recorded in deposit_conversions, all at once.
async function approveWithConversion(req: Request, res: Response) {
  const transactionId = req.params["transactionId"] as string;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const input = parseConversion(body);
  const note = typeof body["note"] === "string" && body["note"].trim() ? body["note"].trim() : null;

  const result = await db.transaction(async (txn) => {
    const tx = await lockPendingDeposit(txn, transactionId);
    const { session } = await pendingUserDeposit(txn, transactionId);
    const usdCredit = await calculateUsdCredit(txn, input);
    const wallet = await getUsdWallet(txn, tx.userId);
    const { balanceBefore, balanceAfter } = await creditWallet(txn, wallet.id, usdCredit);
    const conversion = {
      originalAsset: session.asset,
      originalNetwork: session.network,
      originalAmount: input.originalAmount,
      method: input.method,
      usdRate: input.usdRate,
      rateSource: input.rateSource,
      usdCredit,
    };

    await txn
      .update(transactionsTable)
      .set({
        // The pending row was a zero-amount placeholder; it now records the USD credit.
        walletId: wallet.id,
        currency: "USD",
        status: "COMPLETED",
        amount: usdCredit,
        balanceBefore,
        balanceAfter,
        description: `Deposit · ${input.originalAmount} ${session.asset} → $${usdCredit}`,
        metadata: { ...((tx.metadata as Record<string, unknown> | null) ?? {}), conversion },
        completedAt: new Date(),
      })
      .where(eq(transactionsTable.id, transactionId));

    await txn.insert(depositConversionsTable).values({
      id: generateId("dcv"),
      transactionId,
      userId: tx.userId,
      depositSessionId: session.id,
      ...conversion,
      approvedBy: req.user!.userId,
      note,
    });

    await auditTx(
      txn, req.user!.userId, "APPROVE_DEPOSIT", "transaction", transactionId,
      req.ip || "unknown", req.headers["user-agent"],
      { status: tx.status, walletId: tx.walletId, currency: tx.currency },
      { status: "COMPLETED", ...conversion, walletId: wallet.id, balanceBefore, balanceAfter, note },
    );
    return { userId: tx.userId, conversion };
  });

  void (async () => {
    try {
      const [user] = await db
        .select({ firstName: usersTable.firstName, email: usersTable.email })
        .from(usersTable)
        .where(eq(usersTable.id, result.userId))
        .limit(1);
      if (!user) return;
      const c = result.conversion;
      await sendEmail(
        "depositApprovedUser",
        user.email,
        {
          userName: user.firstName,
          amount: c.usdCredit,
          creditedCurrency: "USD",
          asset: c.originalAsset,
          network: c.originalNetwork,
          originalAmount: c.originalAmount,
          usdRate: c.usdRate,
          dashboardUrl: `${appBaseUrl()}/dashboard`,
          note,
        },
        req.log,
      );
    } catch (err) {
      req.log.error({ err, transactionId }, "Failed to send deposit-approved email");
    }
  })();

  res.json({ success: true, message: "Deposit approved", usdCredit: result.conversion.usdCredit });
}

// POST /api/admin/deposits/:transactionId/approve
router.post("/deposits/:transactionId/approve", async (req, res) => {
  if (usdAccountingOn()) {
    await approveWithConversion(req, res);
    return;
  }
  const transactionId = req.params["transactionId"] as string;
  const { amount, note } = req.body as { amount?: string; note?: string | null };

  if (!isValidAmount(amount)) {
    res.status(400).json({ error: "amount must be a positive number with at most 8 decimals (e.g. '100.50')" });
    return;
  }

  const { tx, wallet } = await db.transaction(async (txn) => {
    const tx = await lockPendingDeposit(txn, transactionId);
    const [wallet] = await txn.select().from(walletsTable).where(eq(walletsTable.id, tx.walletId));
    if (!wallet) throw new HttpError(500, "Wallet missing for transaction");

    const before = { status: tx.status, amount: tx.amount, balanceBefore: tx.balanceBefore, balanceAfter: tx.balanceAfter };
    const { balanceBefore, balanceAfter } = await creditWallet(txn, wallet.id, amount);

    await txn
      .update(transactionsTable)
      .set({
        status: "COMPLETED",
        amount,
        balanceBefore,
        balanceAfter,
        description: note ? `Deposit approved · ${note}` : tx.description,
        completedAt: new Date(),
      })
      .where(eq(transactionsTable.id, transactionId));

    await auditTx(
      txn,
      req.user!.userId,
      "APPROVE_DEPOSIT",
      "transaction",
      transactionId,
      req.ip || "unknown",
      req.headers["user-agent"],
      before,
      { status: "COMPLETED", amount, balanceBefore, balanceAfter, note },
    );

    return { tx, wallet };
  });

  // Fire-and-forget user email
  void (async () => {
    try {
      const [user] = await db
        .select({ firstName: usersTable.firstName, email: usersTable.email })
        .from(usersTable)
        .where(eq(usersTable.id, tx.userId))
        .limit(1);
      if (!user) return;

      const meta = (tx.metadata as Record<string, unknown> | null) ?? {};
      const dashboardUrl = `${appBaseUrl()}/dashboard`;

      await sendEmail(
        "depositApprovedUser",
        user.email,
        {
          userName: user.firstName,
          amount: amount as string,
          creditedCurrency: wallet.currency,
          asset: (meta["asset"] as string) ?? wallet.currency,
          network: (meta["network"] as string) ?? "",
          dashboardUrl,
          note: note ?? null,
        },
        req.log,
      );
    } catch (err) {
      req.log.error({ err, transactionId }, "Failed to send deposit-approved email");
    }
  })();

  res.json({ success: true, message: "Deposit approved" });
});

// POST /api/admin/deposits/:transactionId/reject
router.post("/deposits/:transactionId/reject", async (req, res) => {
  const transactionId = req.params["transactionId"] as string;
  const { reason } = req.body as { reason?: string };

  if (!reason || reason.trim().length === 0) {
    res.status(400).json({ error: "reason is required" });
    return;
  }

  const { tx } = await db.transaction(async (txn) => {
    const tx = await lockPendingDeposit(txn, transactionId);
    await txn
      .update(transactionsTable)
      .set({
        status: "FAILED",
        description: `Deposit rejected · ${reason}`,
        completedAt: new Date(),
      })
      .where(eq(transactionsTable.id, transactionId));
    await auditTx(
      txn,
      req.user!.userId,
      "REJECT_DEPOSIT",
      "transaction",
      transactionId,
      req.ip || "unknown",
      req.headers["user-agent"],
      { status: tx.status },
      { status: "FAILED", reason },
    );
    return { tx };
  });

  void (async () => {
    try {
      const [user] = await db
        .select({ firstName: usersTable.firstName, email: usersTable.email })
        .from(usersTable)
        .where(eq(usersTable.id, tx.userId))
        .limit(1);
      if (!user) return;

      const meta = (tx.metadata as Record<string, unknown> | null) ?? {};
      const supportUrl = `${appBaseUrl()}/profile`;

      await sendEmail(
        "depositRejectedUser",
        user.email,
        {
          userName: user.firstName,
          asset: (meta["asset"] as string) ?? "",
          network: (meta["network"] as string) ?? "",
          reason,
          supportUrl,
        },
        req.log,
      );
    } catch (err) {
      req.log.error({ err, transactionId }, "Failed to send deposit-rejected email");
    }
  })();

  res.json({ success: true, message: "Deposit rejected" });
});

// ============================================================================
// Email settings: SMTP, or Resend's HTTPS API
// ============================================================================

function mapSmtpSettings(s: typeof smtpSettingsTable.$inferSelect) {
  const resend = s.provider === "RESEND";
  return {
    provider: resend ? "RESEND" : "SMTP",
    host: resend ? "" : s.host,
    port: s.port,
    secure: s.secure,
    username: resend ? "" : s.username,
    fromAddress: s.fromAddress,
    fromName: s.fromName,
    enabled: s.enabled,
    hasSecret: !!s.passwordEncrypted,
    lastTestedAt: s.lastTestedAt?.toISOString() ?? null,
    lastTestStatus: s.lastTestStatus ?? null,
  };
}

const EMPTY_SMTP = {
  provider: "RESEND",
  host: "",
  port: 465,
  secure: true,
  username: "",
  fromAddress: "",
  fromName: "Vorta",
  enabled: false,
  hasSecret: false,
  lastTestedAt: null,
  lastTestStatus: null,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// GET /api/admin/smtp — returns current settings, or defaults if unset (200 OK either way)
router.get("/smtp", async (_req, res) => {
  const [row] = await db.select().from(smtpSettingsTable).where(eq(smtpSettingsTable.id, "default")).limit(1);
  if (!row) {
    res.json(EMPTY_SMTP);
    return;
  }
  res.json(mapSmtpSettings(row));
});

// PUT /api/admin/smtp — upsert. The password or API key is never returned.
router.put("/smtp", async (req, res) => {
  const body = req.body as {
    provider?: string;
    host?: string;
    port?: number;
    secure?: boolean;
    username?: string;
    password?: string | null;
    apiKey?: string | null;
    fromAddress?: string;
    fromName?: string;
    enabled?: boolean;
  };
  const provider = body.provider === "RESEND" ? "RESEND" : body.provider === "SMTP" || body.provider === undefined ? "SMTP" : null;
  if (!provider) {
    res.status(400).json({ error: "provider must be SMTP or RESEND" });
    return;
  }
  const fromAddress = body.fromAddress?.trim() ?? "";
  const fromName = body.fromName?.trim() ?? "";
  if (!fromAddress || !EMAIL_RE.test(fromAddress) || !fromName) {
    res.status(400).json({ error: "A valid from address and a from name are required" });
    return;
  }

  let host: string, port: number, secure: boolean, username: string;
  let secret = "";
  if (provider === "RESEND") {
    // Resend needs only an API key; the SMTP columns get fixed values.
    host = "api.resend.com"; port = 443; secure = true; username = "resend";
    secret = body.apiKey?.trim() ?? "";
    if (secret && !secret.startsWith("re_")) {
      res.status(400).json({ error: "That doesn't look like a Resend API key. Resend keys start with re_." });
      return;
    }
  } else {
    host = body.host?.trim() ?? ""; port = Number(body.port); secure = body.secure ?? true; username = body.username?.trim() ?? "";
    secret = body.password ?? "";
    if (!host || !port || !username) {
      res.status(400).json({ error: "host, port and username are required for SMTP" });
      return;
    }
    if (port < 1 || port > 65535) {
      res.status(400).json({ error: "port must be between 1 and 65535" });
      return;
    }
  }

  const [existing] = await db.select().from(smtpSettingsTable).where(eq(smtpSettingsTable.id, "default")).limit(1);

  // Keep the stored secret only when it belongs to the same provider.
  let passwordEncrypted: string;
  if (secret) {
    try {
      passwordEncrypted = encrypt(secret);
    } catch (err) {
      req.log.error({ err }, "Could not encrypt the email secret");
      res.status(400).json({ error: "The server can't store secrets yet: add EMAIL_CREDENTIAL_KEY (32+ random characters) to the API service's variables on Railway, then try again." });
      return;
    }
  } else if (existing && existing.provider === provider) {
    passwordEncrypted = existing.passwordEncrypted;
  } else {
    res.status(400).json({ error: provider === "RESEND" ? "Paste your Resend API key" : "password is required for initial setup" });
    return;
  }

  const values = {
    id: "default" as const,
    provider,
    host,
    port,
    secure,
    username,
    passwordEncrypted,
    fromAddress,
    fromName,
    enabled: body.enabled ?? false,
  };

  let saved: typeof smtpSettingsTable.$inferSelect;
  if (existing) {
    const [updated] = await db
      .update(smtpSettingsTable)
      .set({ ...values, lastTestedAt: existing.provider === provider ? existing.lastTestedAt : null, lastTestStatus: existing.provider === provider ? existing.lastTestStatus : null })
      .where(eq(smtpSettingsTable.id, "default"))
      .returning();
    saved = updated;
  } else {
    const [created] = await db.insert(smtpSettingsTable).values(values).returning();
    saved = created;
  }

  invalidateMailerCache();

  await logAudit(
    req.user!.userId,
    existing ? "UPDATE_SMTP_SETTINGS" : "CREATE_SMTP_SETTINGS",
    "smtp_settings",
    "default",
    req.ip || "unknown",
    req.headers["user-agent"],
    existing ? { provider: existing.provider, host: existing.host, fromAddress: existing.fromAddress, enabled: existing.enabled } : null,
    { provider, host, fromAddress, enabled: values.enabled, secretChanged: !!secret },
  );

  res.json(mapSmtpSettings(saved));
});

// POST /api/admin/smtp/test
router.post("/smtp/test", async (req, res) => {
  const { toAddress } = req.body as { toAddress?: string };
  if (!toAddress) {
    res.status(400).json({ error: "toAddress is required" });
    return;
  }

  const [existing] = await db.select().from(smtpSettingsTable).where(eq(smtpSettingsTable.id, "default")).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Email is not set up yet" });
    return;
  }

  // Force enable for the duration of the test by setting enabled if needed.
  // But we don't want to permanently flip it — instead, send via a one-shot path.
  const mailer = await getMailer(req.log);
  let result: { success: boolean; error?: string };
  if (!mailer) {
    result = { success: false, error: "Email sending is turned off. Turn on 'Enable email sending', save, then test." };
  } else {
    result = await sendEmail(
      "smtpTest",
      toAddress,
      { triggeredBy: req.user!.email, triggeredAt: new Date() },
      req.log,
    );
  }

  await db
    .update(smtpSettingsTable)
    .set({
      lastTestedAt: new Date(),
      lastTestStatus: result.success ? "success" : (result.error ?? "failed"),
    })
    .where(eq(smtpSettingsTable.id, "default"));

  res.json({ success: result.success, message: result.success ? "Test email sent" : (result.error ?? "Test failed") });
});



// ============================================================================
// Withdrawal queue + approve/reject + withdraw config
// ============================================================================

function mapAdminWithdrawal(
  row: {
    withdrawal: typeof withdrawalsTable.$inferSelect;
    user: { id: string; email: string; firstName: string; lastName: string; kycStatus: string };
  },
) {
  const w = row.withdrawal;
  return {
    id: w.id,
    userId: row.user.id,
    userEmail: row.user.email,
    userName: `${row.user.firstName} ${row.user.lastName}`.trim(),
    kycStatus: row.user.kycStatus,
    status: w.status,
    asset: w.asset,
    network: w.network,
    destinationAddress: w.destinationAddress,
    amount: w.amount,
    reference: w.reference,
    adminNotes: w.adminNotes ?? null,
    rejectionReason: w.rejectionReason ?? null,
    txHash: w.txHash ?? null,
    createdAt: w.createdAt.toISOString(),
  };
}

router.get("/withdrawals/pending", async (_req, res) => {
  const rows = await db
    .select({
      withdrawal: withdrawalsTable,
      user: {
        id: usersTable.id,
        email: usersTable.email,
        firstName: usersTable.firstName,
        lastName: usersTable.lastName,
        kycStatus: usersTable.kycStatus,
      },
    })
    .from(withdrawalsTable)
    .innerJoin(usersTable, eq(usersTable.id, withdrawalsTable.userId))
    .where(eq(withdrawalsTable.status, "PENDING"))
    .orderBy(desc(withdrawalsTable.createdAt));
  res.json(rows.map(mapAdminWithdrawal));
});

router.post("/withdrawals/:id/approve", async (req, res) => {
  const id = req.params["id"] as string;
  const { txHash, adminNotes } = req.body as { txHash?: string; adminNotes?: string | null };
  if (!txHash || typeof txHash !== "string" || txHash.trim().length === 0) {
    res.status(400).json({ error: "txHash is required" });
    return;
  }
  const { w, before } = await db.transaction(async (txn) => {
    const w = await lockPendingWithdrawal(txn, id);
    const now = new Date();
    await txn
      .update(withdrawalsTable)
      .set({
        status: "APPROVED",
        txHash: txHash.trim(),
        adminNotes: adminNotes ?? null,
        processedAt: now,
        processedBy: req.user!.userId,
      })
      .where(eq(withdrawalsTable.id, id));
    if (w.transactionId) {
      await txn
        .update(transactionsTable)
        .set({ status: "COMPLETED", completedAt: now })
        .where(eq(transactionsTable.id, w.transactionId));
    }
    return { w, before: { status: w.status } };
  });

  await logAudit(
    req.user!.userId,
    "APPROVE_WITHDRAWAL",
    "withdrawal",
    id,
    req.ip || "unknown",
    req.headers["user-agent"],
    before,
    { status: "APPROVED", txHash, adminNotes },
  );

  void (async () => {
    try {
      const [user] = await db
        .select({ firstName: usersTable.firstName, email: usersTable.email })
        .from(usersTable)
        .where(eq(usersTable.id, w.userId))
        .limit(1);
      if (!user) return;
      const dashboardUrl = `${appBaseUrl()}/dashboard`;
      await sendEmail(
        "withdrawalApprovedUser",
        user.email,
        {
          userName: user.firstName,
          amount: w.amount,
          asset: w.asset,
          network: w.network,
          destinationAddress: w.destinationAddress,
          txHash: txHash.trim(),
          adminNotes: adminNotes ?? null,
          dashboardUrl,
        },
        req.log,
      );
    } catch (err) {
      req.log.error({ err, withdrawalId: id }, "Failed to send withdrawal-approved email");
    }
  })();

  res.json({ success: true, message: "Withdrawal approved" });
});

router.post("/withdrawals/:id/reject", async (req, res) => {
  const id = req.params["id"] as string;
  const { reason } = req.body as { reason?: string };
  if (!reason || reason.trim().length === 0) {
    res.status(400).json({ error: "reason is required" });
    return;
  }
  const { w, before } = await db.transaction(async (txn) => {
    const w = await lockPendingWithdrawal(txn, id);
    const now = new Date();
    // Refund to the wallet the withdrawal was taken from (USD once USD
    // accounting is on); withdrawals made before ledger links used USDT.
    const [debited] = w.transactionId
      ? await txn.select({ walletId: transactionsTable.walletId }).from(transactionsTable).where(eq(transactionsTable.id, w.transactionId))
      : [];
    const [wallet] = await txn
      .select()
      .from(walletsTable)
      .where(debited
        ? eq(walletsTable.id, debited.walletId)
        : and(eq(walletsTable.userId, w.userId), eq(walletsTable.currency, "USDT")));
    if (!wallet) throw new HttpError(500, "Wallet for this withdrawal is missing — cannot refund");

    await creditWallet(txn, wallet.id, w.amount);

    await txn
      .update(withdrawalsTable)
      .set({
        status: "REJECTED",
        rejectionReason: reason.trim(),
        processedAt: now,
        processedBy: req.user!.userId,
      })
      .where(eq(withdrawalsTable.id, id));

    if (w.transactionId) {
      await txn
        .update(transactionsTable)
        .set({ status: "FAILED", completedAt: now, description: `Withdrawal rejected · ${reason.trim()}` })
        .where(eq(transactionsTable.id, w.transactionId));
    }
    return { w, before: { status: w.status } };
  });

  await logAudit(
    req.user!.userId,
    "REJECT_WITHDRAWAL",
    "withdrawal",
    id,
    req.ip || "unknown",
    req.headers["user-agent"],
    before,
    { status: "REJECTED", reason: reason.trim() },
  );

  void (async () => {
    try {
      const [user] = await db
        .select({ firstName: usersTable.firstName, email: usersTable.email })
        .from(usersTable)
        .where(eq(usersTable.id, w.userId))
        .limit(1);
      if (!user) return;
      const supportUrl = `${appBaseUrl()}/profile`;
      await sendEmail(
        "withdrawalRejectedUser",
        user.email,
        {
          userName: user.firstName,
          amount: w.amount,
          asset: w.asset,
          network: w.network,
          reason: reason.trim(),
          supportUrl,
        },
        req.log,
      );
    } catch (err) {
      req.log.error({ err, withdrawalId: id }, "Failed to send withdrawal-rejected email");
    }
  })();

  res.json({ success: true, message: "Withdrawal rejected and refunded" });
});

router.patch("/deposit-wallets/:id/withdraw-config", async (req, res) => {
  const id = req.params["id"] as string;
  const [existing] = await db.select().from(depositWalletsTable).where(eq(depositWalletsTable.id, id)).limit(1);
  if (!existing) { res.status(404).json({ error: "Deposit wallet not found" }); return; }

  const { withdrawEnabled, maxWithdrawPerTxUnverified, maxWithdrawPerTxVerified } = req.body as {
    withdrawEnabled?: boolean;
    maxWithdrawPerTxUnverified?: string | null;
    maxWithdrawPerTxVerified?: string | null;
  };

  const update: Partial<typeof depositWalletsTable.$inferInsert> = {};
  if (withdrawEnabled !== undefined) update.withdrawEnabled = withdrawEnabled;
  if (maxWithdrawPerTxUnverified !== undefined) update.maxWithdrawPerTxUnverified = maxWithdrawPerTxUnverified;
  if (maxWithdrawPerTxVerified !== undefined) update.maxWithdrawPerTxVerified = maxWithdrawPerTxVerified;

  const [updated] = await db.update(depositWalletsTable).set(update).where(eq(depositWalletsTable.id, id)).returning();

  await logAudit(
    req.user!.userId,
    "UPDATE_WITHDRAW_CONFIG",
    "deposit_wallet",
    id,
    req.ip || "unknown",
    req.headers["user-agent"],
    {
      withdrawEnabled: existing.withdrawEnabled,
      maxWithdrawPerTxUnverified: existing.maxWithdrawPerTxUnverified,
      maxWithdrawPerTxVerified: existing.maxWithdrawPerTxVerified,
    },
    update,
  );

  res.json(mapDepositWallet(updated));
});



// ============================================================================
// KYC — profile queue, detail, review, and tax-ID reveal
// ============================================================================

router.get("/kyc/profiles/queue", async (req, res) => {
  const status = (req.query["status"] as string) || "SUBMITTED";
  const validStatuses = ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "ALL"];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: "Invalid status filter" });
    return;
  }

  const whereClause = status === "ALL"
    ? undefined
    : eq(kycProfilesTable.status, status as "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED");

  const baseQuery = db
    .select({
      profileId: kycProfilesTable.id,
      userId: usersTable.id,
      userEmail: usersTable.email,
      userFirstName: usersTable.firstName,
      userLastName: usersTable.lastName,
      profileStatus: kycProfilesTable.status,
      submittedAt: kycProfilesTable.submittedAt,
      screeningResult: kycProfilesTable.screeningResult,
      legalFirstName: kycProfilesTable.legalFirstName,
      legalLastName: kycProfilesTable.legalLastName,
      countryOfResidence: kycProfilesTable.countryOfResidence,
      primaryTaxResidency: kycProfilesTable.primaryTaxResidency,
    })
    .from(kycProfilesTable)
    .innerJoin(usersTable, eq(usersTable.id, kycProfilesTable.userId));

  const rows = whereClause
    ? await baseQuery.where(whereClause).orderBy(desc(kycProfilesTable.submittedAt))
    : await baseQuery.orderBy(desc(kycProfilesTable.submittedAt));

  // Count docs per profile in one query
  const profileIds = rows.map((r) => r.profileId);
  let docCountsByProfile = new Map<string, number>();
  if (profileIds.length > 0) {
    const counts = await db
      .select({ profileId: kycDocumentsTable.profileId })
      .from(kycDocumentsTable)
      .where(inArray(kycDocumentsTable.profileId, profileIds));
    for (const c of counts) {
      if (c.profileId) docCountsByProfile.set(c.profileId, (docCountsByProfile.get(c.profileId) ?? 0) + 1);
    }
  }

  res.json(rows.map((r) => ({
    profileId: r.profileId,
    userId: r.userId,
    userEmail: r.userEmail,
    userName: `${r.userFirstName} ${r.userLastName}`.trim(),
    profileStatus: r.profileStatus,
    submittedAt: r.submittedAt?.toISOString() ?? null,
    screeningResult: r.screeningResult ?? null,
    legalName: `${r.legalFirstName ?? ""} ${r.legalLastName ?? ""}`.trim() || null,
    countryOfResidence: r.countryOfResidence,
    primaryTaxResidency: r.primaryTaxResidency,
    documentCount: docCountsByProfile.get(r.profileId) ?? 0,
  })));
});

router.get("/kyc/profiles/:userId", async (req, res) => {
  const userId = req.params["userId"] as string;

  const [row] = await db
    .select({
      profile: kycProfilesTable,
      userEmail: usersTable.email,
      userFirstName: usersTable.firstName,
      userLastName: usersTable.lastName,
      userKycStatus: usersTable.kycStatus,
    })
    .from(kycProfilesTable)
    .innerJoin(usersTable, eq(usersTable.id, kycProfilesTable.userId))
    .where(eq(kycProfilesTable.userId, userId))
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }

  const docs = await db
    .select()
    .from(kycDocumentsTable)
    .where(eq(kycDocumentsTable.profileId, row.profile.id))
    .orderBy(desc(kycDocumentsTable.createdAt));

  const p = row.profile;
  const jurisdictionRaw = p.primaryTaxResidency;
  const jurisdiction = jurisdictionRaw === "US" || jurisdictionRaw === "UK" ? jurisdictionRaw : "OTHER";

  res.json({
    profile: {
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
      screeningResult: p.screeningResult ?? null,
      screeningNotes: p.screeningNotes ?? null,
      screeningPerformedAt: p.screeningPerformedAt?.toISOString() ?? null,
      submittedAt: p.submittedAt?.toISOString() ?? null,
      reviewedAt: p.reviewedAt?.toISOString() ?? null,
      reviewNotes: p.reviewNotes,
      rejectionReason: p.rejectionReason,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    },
    user: {
      email: row.userEmail,
      firstName: row.userFirstName,
      lastName: row.userLastName,
      kycStatus: row.userKycStatus,
    },
    documents: docs.map(mapKycDocument),
  });
});

router.post("/kyc/profiles/:userId/review", async (req, res) => {
  const userId = req.params["userId"] as string;
  const { decision, notes } = req.body as { decision?: "APPROVED" | "REJECTED"; notes?: string };

  if (decision !== "APPROVED" && decision !== "REJECTED") {
    res.status(400).json({ error: "decision must be APPROVED or REJECTED" });
    return;
  }
  if (decision === "REJECTED" && (!notes || notes.trim().length === 0)) {
    res.status(400).json({ error: "notes required when rejecting" });
    return;
  }

  const [profile] = await db.select().from(kycProfilesTable).where(eq(kycProfilesTable.userId, userId)).limit(1);
  if (!profile) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }
  if (profile.status !== "SUBMITTED") {
    res.status(409).json({ error: `Cannot review profile in status ${profile.status}` });
    return;
  }

  const before = { status: profile.status };
  const now = new Date();
  // COMPLIANCE: retention = submission + 5 years (US baseline). Adjust per jurisdiction.
  const retentionExpiresAt = new Date(now);
  retentionExpiresAt.setFullYear(retentionExpiresAt.getFullYear() + 5);

  await db.transaction(async (txn) => {
    await txn.update(kycProfilesTable).set({
      status: decision,
      reviewedAt: now,
      reviewedBy: req.user!.userId,
      reviewNotes: notes?.trim() ?? null,
      rejectionReason: decision === "REJECTED" ? notes?.trim() ?? null : null,
      retentionExpiresAt,
    }).where(eq(kycProfilesTable.id, profile.id));

    // Propagate to users.kyc_status
    await txn.update(usersTable).set({
      kycStatus: decision === "APPROVED" ? "APPROVED" : "REJECTED",
    }).where(eq(usersTable.id, userId));

    // On approve, mark all pending docs approved for consistency
    if (decision === "APPROVED") {
      await txn.update(kycDocumentsTable).set({
        status: "APPROVED",
        reviewedBy: req.user!.userId,
        reviewedAt: now,
      }).where(and(
        eq(kycDocumentsTable.profileId, profile.id),
        eq(kycDocumentsTable.status, "PENDING"),
      ));
    }
  });

  await logAudit(
    req.user!.userId,
    decision === "APPROVED" ? "APPROVE_KYC_PROFILE" : "REJECT_KYC_PROFILE",
    "kyc_profile",
    profile.id,
    req.ip || "unknown",
    req.headers["user-agent"],
    before,
    { status: decision, notes: notes?.trim() ?? null },
  );


  void (async () => {
    try {
      const [reviewedUser] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
      if (!reviewedUser) return;
      if (decision === "APPROVED") {
        const dashboardUrl = `${appBaseUrl()}/dashboard`;
        await sendEmail(
          "kycApprovedUser",
          reviewedUser.email,
          { userName: `${reviewedUser.firstName} ${reviewedUser.lastName}`.trim(), dashboardUrl },
        );
      } else {
        const supportUrl = `${appBaseUrl()}/dashboard`;
        await sendEmail(
          "kycRejectedUser",
          reviewedUser.email,
          { userName: `${reviewedUser.firstName} ${reviewedUser.lastName}`.trim(), reason: notes?.trim() ?? "No reason provided", supportUrl },
        );
      }
    } catch (err) {
      req.log.error({ err, userId, decision }, "Failed to send KYC review notification");
    }
  })();

  res.json({ success: true, message: `Profile ${decision.toLowerCase()}` });
});

// Reveal decrypted tax ID for 30 seconds — requires reason, audit-logged
router.post("/kyc/profiles/:userId/reveal-tax-id", async (req, res) => {
  const userId = req.params["userId"] as string;
  const { reason } = req.body as { reason?: string };
  if (!reason || reason.trim().length < 8) {
    res.status(400).json({ error: "A reason of at least 8 characters is required" });
    return;
  }

  const [profile] = await db.select().from(kycProfilesTable).where(eq(kycProfilesTable.userId, userId)).limit(1);
  if (!profile) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }
  if (!profile.taxIdCipher) {
    res.status(404).json({ error: "No tax ID on file for this user" });
    return;
  }

  let plaintext: string;
  try {
    plaintext = decryptTaxId(profile.taxIdCipher);
  } catch (err) {
    req.log.error({ err, profileId: profile.id }, "Failed to decrypt tax ID");
    res.status(500).json({ error: "Failed to decrypt tax ID" });
    return;
  }

  // Audit log — never include plaintext in log payload
  await logAudit(
    req.user!.userId,
    "REVEAL_TAX_ID",
    "kyc_profile",
    profile.id,
    req.ip || "unknown",
    req.headers["user-agent"],
    null,
    { reason: reason.trim(), targetUserId: userId },
  );

  const expiresAt = new Date(Date.now() + 30 * 1000);
  res.json({
    plaintext,
    expiresAt: expiresAt.toISOString(),
    note: "This value will not be re-served. Cache is disabled.",
  });
});



// ============================================================================
// Concierge — admin queue, detail, message, status transitions
// ============================================================================

router.get("/concierge/requests", async (req, res) => {
  const status = req.query["status"] as string | undefined;
  const category = req.query["category"] as string | undefined;

  const conditions = [];
  if (status && status !== "ALL") conditions.push(eq(conciergeRequestsTable.status, status as "NEW" | "CLARIFYING" | "QUOTED" | "PAID_HOLDING" | "FULFILLING" | "COMPLETED" | "CANCELLED"));
  if (category && category !== "ALL") conditions.push(eq(conciergeRequestsTable.category, category as "GIFT" | "FLIGHT" | "EVENT" | "BILL_PAYMENT"));

  const rows = await db
    .select({
      request: conciergeRequestsTable,
      user: {
        id: usersTable.id,
        email: usersTable.email,
        firstName: usersTable.firstName,
        lastName: usersTable.lastName,
        kycStatus: usersTable.kycStatus,
      },
    })
    .from(conciergeRequestsTable)
    .innerJoin(usersTable, eq(usersTable.id, conciergeRequestsTable.userId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(conciergeRequestsTable.createdAt));

  res.json(rows.map((r) => ({
    ...mapConciergeRequest(r.request),
    userEmail: r.user.email,
    userName: `${r.user.firstName} ${r.user.lastName}`.trim(),
    userKycStatus: r.user.kycStatus,
  })));
});

router.get("/concierge/requests/:id", async (req, res) => {
  const id = req.params["id"] as string;
  const [row] = await db
    .select({
      request: conciergeRequestsTable,
      user: {
        id: usersTable.id,
        email: usersTable.email,
        firstName: usersTable.firstName,
        lastName: usersTable.lastName,
        kycStatus: usersTable.kycStatus,
      },
    })
    .from(conciergeRequestsTable)
    .innerJoin(usersTable, eq(usersTable.id, conciergeRequestsTable.userId))
    .where(eq(conciergeRequestsTable.id, id))
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "Request not found" });
    return;
  }

  const messages = await db
    .select()
    .from(conciergeMessagesTable)
    .where(eq(conciergeMessagesTable.requestId, id))
    .orderBy(conciergeMessagesTable.createdAt);

  res.json({
    request: {
      ...mapConciergeRequest(row.request),
      userEmail: row.user.email,
      userName: `${row.user.firstName} ${row.user.lastName}`.trim(),
      userKycStatus: row.user.kycStatus,
    },
    messages: messages.map(mapConciergeMessage),
  });
});

router.post("/concierge/requests/:id/messages", async (req, res) => {
  const id = req.params["id"] as string;
  const { body, attachments } = req.body as { body?: string; attachments?: unknown };
  if (!body || typeof body !== "string" || body.trim().length === 0) {
    res.status(400).json({ error: "Message body is required" });
    return;
  }
  const [request] = await db.select().from(conciergeRequestsTable).where(eq(conciergeRequestsTable.id, id)).limit(1);
  if (!request) {
    res.status(404).json({ error: "Request not found" });
    return;
  }

  const [message] = await db.insert(conciergeMessagesTable).values({
    id: generateId("cncm"),
    requestId: id,
    authorId: req.user!.userId,
    authorRole: "ADMIN",
    body: body.trim(),
    attachments: Array.isArray(attachments) ? attachments : null,
  }).returning();

  // Auto-transition NEW → CLARIFYING when admin first messages
  if (request.status === "NEW") {
    await db.update(conciergeRequestsTable).set({
      status: "CLARIFYING",
      assignedAdminId: req.user!.userId,
    }).where(eq(conciergeRequestsTable.id, id));
  }

  res.status(201).json(mapConciergeMessage(message));
});

router.post("/concierge/requests/:id/quote", async (req, res) => {
  const id = req.params["id"] as string;
  const { amount, notes } = req.body as { amount?: string; notes?: string };
  if (!amount || !/^[0-9]+(\.[0-9]+)?$/.test(amount) || parseFloat(amount) <= 0) {
    res.status(400).json({ error: "Valid positive amount required" });
    return;
  }
  const request = await db.transaction(async (txn) => {
    const request = await lockConciergeRequest(txn, id);
    if (request.status === "COMPLETED" || request.status === "CANCELLED") {
      throw new HttpError(409, "Cannot quote a closed request");
    }
    // Re-quoting a paid request would let the user be charged a second time.
    if (request.heldAmount) {
      throw new HttpError(409, "Cannot quote a request that is already paid. Cancel and refund it first.");
    }
    await txn.update(conciergeRequestsTable).set({
      status: "QUOTED",
      quotedAmount: amount,
      quotedAt: new Date(),
      quoteNotes: notes?.trim() || null,
      assignedAdminId: req.user!.userId,
    }).where(eq(conciergeRequestsTable.id, id));
    await auditTx(
      txn, req.user!.userId, "CONCIERGE_QUOTE", "concierge_request", id,
      req.ip || "unknown", req.headers["user-agent"],
      { prevStatus: request.status }, { amount, notes: notes?.trim() ?? null },
    );
    return request;
  });

  await db.insert(conciergeMessagesTable).values({
    id: generateId("cncm"),
    requestId: id,
    authorId: req.user!.userId,
    authorRole: "SYSTEM",
    body: `Quote issued: ${formatConcierge(amount)}.${notes ? ` Note: ${notes.trim()}` : ""}`,
    attachments: null,
  });

  res.json({ success: true });
});

router.post("/concierge/requests/:id/start-fulfilling", async (req, res) => {
  const id = req.params["id"] as string;
  await db.transaction(async (txn) => {
    const request = await lockConciergeRequest(txn, id);
    if (request.status !== "PAID_HOLDING") {
      throw new HttpError(409, `Cannot start fulfilling from status ${request.status}`);
    }
    await txn.update(conciergeRequestsTable).set({
      status: "FULFILLING",
    }).where(eq(conciergeRequestsTable.id, id));
  });
  await db.insert(conciergeMessagesTable).values({
    id: generateId("cncm"),
    requestId: id, authorId: req.user!.userId, authorRole: "SYSTEM",
    body: "Fulfillment started.", attachments: null,
  });
  res.json({ success: true });
});

router.post("/concierge/requests/:id/complete", async (req, res) => {
  const id = req.params["id"] as string;
  const { note } = req.body as { note?: string };
  const request = await db.transaction(async (txn) => {
    const request = await lockConciergeRequest(txn, id);
    if (request.status !== "FULFILLING" && request.status !== "PAID_HOLDING") {
      throw new HttpError(409, `Cannot complete from status ${request.status}`);
    }
    await txn.update(conciergeRequestsTable).set({
      status: "COMPLETED",
      completedAt: new Date(),
    }).where(eq(conciergeRequestsTable.id, id));
    await auditTx(
      txn, req.user!.userId, "CONCIERGE_COMPLETE", "concierge_request", id,
      req.ip || "unknown", req.headers["user-agent"],
      { prevStatus: request.status }, { heldAmount: request.heldAmount },
    );
    return request;
  });
  await db.insert(conciergeMessagesTable).values({
    id: generateId("cncm"),
    requestId: id, authorId: req.user!.userId, authorRole: "SYSTEM",
    body: `Completed.${note ? ` Note: ${note.trim()}` : ""}`,
    attachments: null,
  });
  res.json({ success: true });
});

// Admin cancel — refunds held funds
router.post("/concierge/requests/:id/cancel-refund", async (req, res) => {
  const id = req.params["id"] as string;
  const { reason } = req.body as { reason?: string };
  if (!reason || reason.trim().length === 0) {
    res.status(400).json({ error: "Reason required" });
    return;
  }
  const request = await db.transaction(async (txn) => {
    const request = await lockConciergeRequest(txn, id);
    if (request.status === "COMPLETED" || request.status === "CANCELLED") {
      throw new HttpError(409, "Already closed");
    }
    // Refund held funds if any
    let refundCurrency = "USDT";
    if (request.heldAmount) {
      // Refund to the wallet the payment was taken from, found through its ledger
      // row (USD once USD accounting is on). Payments made before ledger rows
      // existed were always taken from USDT.
      const [hold] = await txn
        .select({ walletId: transactionsTable.walletId })
        .from(transactionsTable)
        .where(and(
          eq(transactionsTable.userId, request.userId),
          sql`${transactionsTable.metadata}->>'conciergeRequestId' = ${id}`,
          sql`${transactionsTable.metadata}->>'hold' = 'true'`,
        ))
        .orderBy(desc(transactionsTable.createdAt))
        .limit(1);
      const [wallet] = await txn
        .select()
        .from(walletsTable)
        .where(hold
          ? eq(walletsTable.id, hold.walletId)
          : and(eq(walletsTable.userId, request.userId), eq(walletsTable.currency, "USDT")));
      if (!wallet) throw new HttpError(500, "Failed to cancel");
      refundCurrency = wallet.currency;
      const balances = await creditWallet(txn, wallet.id, request.heldAmount);
      await writeLedger(txn, {
        userId: request.userId,
        walletId: wallet.id,
        type: "REFUND",
        amount: request.heldAmount,
        currency: wallet.currency,
        ...balances,
        description: `Refund · ${request.title}`,
        metadata: { conciergeRequestId: id, reason: reason.trim(), refundedBy: req.user!.userId },
      });
    }
    await txn.update(conciergeRequestsTable).set({
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancellationReason: reason.trim(),
    }).where(eq(conciergeRequestsTable.id, id));
    await txn.insert(conciergeMessagesTable).values({
      id: generateId("cncm"),
      requestId: id, authorId: req.user!.userId, authorRole: "SYSTEM",
      body: `Admin cancelled: ${reason.trim()}.${request.heldAmount ? ` Refunded ${refundCurrency === "USD" ? formatUsd(request.heldAmount) : `${request.heldAmount} ${refundCurrency}`}.` : ""}`,
      attachments: null,
    });
    await auditTx(
      txn, req.user!.userId, "CONCIERGE_CANCEL_REFUND", "concierge_request", id,
      req.ip || "unknown", req.headers["user-agent"],
      { prevStatus: request.status, heldAmount: request.heldAmount }, { reason: reason.trim() },
    );
    return request;
  });

  res.json({ success: true });
});



// ============================================================================
// Invest — admin CRUD for informational partner directory
// ============================================================================

router.get("/invest/partners", async (_req, res) => {
  const rows = await db
    .select()
    .from(investPartnersTable)
    .orderBy(asc(investPartnersTable.displayOrder), asc(investPartnersTable.name));
  res.json(rows.map(mapInvestPartner));
});

router.post("/invest/partners", async (req, res) => {
  const { name, logoUrl, category, description, ctaLabel, ctaUrl, displayOrder, isActive } = req.body as {
    name?: string; logoUrl?: string | null; category?: string; description?: string;
    ctaLabel?: string; ctaUrl?: string; displayOrder?: number; isActive?: boolean;
  };

  if (!name || !name.trim()) { res.status(400).json({ error: "Name required" }); return; }
  if (!category || !category.trim()) { res.status(400).json({ error: "Category required" }); return; }
  if (!description || !description.trim()) { res.status(400).json({ error: "Description required" }); return; }
  if (!ctaUrl || !ctaUrl.trim()) { res.status(400).json({ error: "CTA URL required" }); return; }
  try {
    new URL(ctaUrl);
  } catch {
    res.status(400).json({ error: "CTA URL must be a valid absolute URL" });
    return;
  }

  const [partner] = await db.insert(investPartnersTable).values({
    id: generateId("inv"),
    name: name.trim(),
    logoUrl: logoUrl?.trim() || null,
    category: category.trim(),
    description: description.trim(),
    ctaLabel: ctaLabel?.trim() || "Learn more",
    ctaUrl: ctaUrl.trim(),
    displayOrder: typeof displayOrder === "number" ? displayOrder : 100,
    isActive: typeof isActive === "boolean" ? isActive : true,
  }).returning();

  await logAudit(
    req.user!.userId, "INVEST_PARTNER_CREATE", "invest_partner", partner.id,
    req.ip || "unknown", req.headers["user-agent"],
    null, { name: partner.name, category: partner.category },
  );

  res.status(201).json(mapInvestPartner(partner));
});

router.patch("/invest/partners/:id", async (req, res) => {
  const id = req.params["id"] as string;
  const [existing] = await db.select().from(investPartnersTable).where(eq(investPartnersTable.id, id)).limit(1);
  if (!existing) { res.status(404).json({ error: "Partner not found" }); return; }

  const { name, logoUrl, category, description, ctaLabel, ctaUrl, displayOrder, isActive } = req.body as {
    name?: string; logoUrl?: string | null; category?: string; description?: string;
    ctaLabel?: string; ctaUrl?: string; displayOrder?: number; isActive?: boolean;
  };

  if (ctaUrl !== undefined) {
    try { new URL(ctaUrl); }
    catch { res.status(400).json({ error: "CTA URL must be a valid absolute URL" }); return; }
  }

  const updates: Partial<typeof investPartnersTable.$inferInsert> = {};
  if (name !== undefined) updates.name = name.trim();
  if (logoUrl !== undefined) updates.logoUrl = logoUrl?.trim() || null;
  if (category !== undefined) updates.category = category.trim();
  if (description !== undefined) updates.description = description.trim();
  if (ctaLabel !== undefined) updates.ctaLabel = ctaLabel.trim() || "Learn more";
  if (ctaUrl !== undefined) updates.ctaUrl = ctaUrl.trim();
  if (displayOrder !== undefined) updates.displayOrder = displayOrder;
  if (isActive !== undefined) updates.isActive = isActive;

  const [updated] = await db.update(investPartnersTable)
    .set(updates)
    .where(eq(investPartnersTable.id, id))
    .returning();

  await logAudit(
    req.user!.userId, "INVEST_PARTNER_UPDATE", "invest_partner", id,
    req.ip || "unknown", req.headers["user-agent"],
    { name: existing.name, isActive: existing.isActive },
    { name: updated.name, isActive: updated.isActive },
  );

  res.json(mapInvestPartner(updated));
});

router.delete("/invest/partners/:id", async (req, res) => {
  const id = req.params["id"] as string;
  const [existing] = await db.select().from(investPartnersTable).where(eq(investPartnersTable.id, id)).limit(1);
  if (!existing) { res.status(404).json({ error: "Partner not found" }); return; }

  await db.delete(investPartnersTable).where(eq(investPartnersTable.id, id));

  await logAudit(
    req.user!.userId, "INVEST_PARTNER_DELETE", "invest_partner", id,
    req.ip || "unknown", req.headers["user-agent"],
    { name: existing.name }, null,
  );

  res.json({ success: true });
});



// ============================================================================
// Transfers — admin queue, detail, quote/start/complete/reject/refund
// ============================================================================

router.get("/transfers", async (req, res) => {
  const status = req.query["status"] as string | undefined;
  const destinationType = req.query["destinationType"] as string | undefined;

  const conditions = [];
  if (status && status !== "ALL") {
    conditions.push(eq(transferRequestsTable.status, status as "NEW" | "REVIEWING" | "QUOTED" | "PAID_HOLDING" | "PROCESSING" | "COMPLETED" | "REJECTED" | "CANCELLED"));
  }
  if (destinationType && destinationType !== "ALL") {
    conditions.push(eq(transferRequestsTable.destinationType, destinationType as "CRYPTO_WALLET" | "BANK_WIRE" | "ACH" | "SEPA_INTERNATIONAL" | "ONLINE_PAYMENT"));
  }

  const rows = await db
    .select({
      transfer: transferRequestsTable,
      user: {
        id: usersTable.id,
        email: usersTable.email,
        firstName: usersTable.firstName,
        lastName: usersTable.lastName,
        kycStatus: usersTable.kycStatus,
      },
    })
    .from(transferRequestsTable)
    .innerJoin(usersTable, eq(usersTable.id, transferRequestsTable.userId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(transferRequestsTable.createdAt));

  res.json(rows.map((r) => ({
    ...mapTransfer(r.transfer),
    userEmail: r.user.email,
    userName: `${r.user.firstName} ${r.user.lastName}`.trim(),
    userKycStatus: r.user.kycStatus,
  })));
});

router.get("/transfers/:id", async (req, res) => {
  const id = req.params["id"] as string;
  const [row] = await db
    .select({
      transfer: transferRequestsTable,
      user: {
        id: usersTable.id,
        email: usersTable.email,
        firstName: usersTable.firstName,
        lastName: usersTable.lastName,
        kycStatus: usersTable.kycStatus,
      },
    })
    .from(transferRequestsTable)
    .innerJoin(usersTable, eq(usersTable.id, transferRequestsTable.userId))
    .where(eq(transferRequestsTable.id, id))
    .limit(1);
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  res.json({
    ...mapTransfer(row.transfer),
    userEmail: row.user.email,
    userName: `${row.user.firstName} ${row.user.lastName}`.trim(),
    userKycStatus: row.user.kycStatus,
  });
});

// Admin marks under review (NEW → REVIEWING)
router.post("/transfers/:id/start-review", async (req, res) => {
  const id = req.params["id"] as string;
  await db.transaction(async (txn) => {
    const t = await lockTransfer(txn, id);
    if (t.status !== "NEW") throw new HttpError(409, `Cannot start review from ${t.status}`);
    await txn.update(transferRequestsTable).set({
      status: "REVIEWING",
      assignedAdminId: req.user!.userId,
    }).where(eq(transferRequestsTable.id, id));
  });
  res.json({ success: true });
});

// Admin sends quote — sets fee, total, notes
router.post("/transfers/:id/quote", async (req, res) => {
  const id = req.params["id"] as string;
  const { fee, notes } = req.body as { fee?: string; notes?: string };
  if (!fee || !/^[0-9]+(\.[0-9]+)?$/.test(fee) || parseFloat(fee) < 0) {
    res.status(400).json({ error: "Valid non-negative fee required" }); return;
  }
  await db.transaction(async (txn) => {
    const t = await lockTransfer(txn, id);
    if (["COMPLETED", "CANCELLED", "REJECTED", "PROCESSING", "PAID_HOLDING"].includes(t.status)) {
      throw new HttpError(409, `Cannot quote a ${t.status.toLowerCase()} request`);
    }
    const [{ total }] = await txn
      .update(transferRequestsTable)
      .set({
        status: "QUOTED",
        quotedFee: fee,
        quotedTotal: sql`${transferRequestsTable.sourceAmount} + ${fee}::numeric(18,8)`,
        quotedAt: new Date(),
        quoteNotes: notes?.trim() || null,
        assignedAdminId: req.user!.userId,
      })
      .where(eq(transferRequestsTable.id, id))
      .returning({ total: transferRequestsTable.quotedTotal });
    await auditTx(
      txn, req.user!.userId, "TRANSFER_QUOTE", "transfer_request", id,
      req.ip || "unknown", req.headers["user-agent"],
      { prevStatus: t.status }, { fee, total, notes: notes?.trim() ?? null },
    );
  });

  res.json({ success: true });
});

// Admin starts processing (after user accepted quote and funds are held)
router.post("/transfers/:id/start-processing", async (req, res) => {
  const id = req.params["id"] as string;
  await db.transaction(async (txn) => {
    const t = await lockTransfer(txn, id);
    if (t.status !== "PAID_HOLDING") throw new HttpError(409, `Cannot start processing from ${t.status}`);
    await txn.update(transferRequestsTable).set({
      status: "PROCESSING",
      processingStartedAt: new Date(),
    }).where(eq(transferRequestsTable.id, id));
  });
  res.json({ success: true });
});

// Admin marks completed with fulfillment reference (tx hash, wire ref, etc.)
router.post("/transfers/:id/complete", async (req, res) => {
  const id = req.params["id"] as string;
  const { reference, notes } = req.body as { reference?: string; notes?: string };
  if (!reference || !reference.trim()) {
    res.status(400).json({ error: "Fulfillment reference is required (tx hash, wire ref, etc.)" }); return;
  }
  await db.transaction(async (txn) => {
    const t = await lockTransfer(txn, id);
    if (t.status !== "PROCESSING" && t.status !== "PAID_HOLDING") {
      throw new HttpError(409, `Cannot complete from ${t.status}`);
    }
    await txn.update(transferRequestsTable).set({
      status: "COMPLETED",
      completedAt: new Date(),
      fulfillmentReference: reference.trim(),
      fulfillmentNotes: notes?.trim() || null,
    }).where(eq(transferRequestsTable.id, id));
    await auditTx(
      txn, req.user!.userId, "TRANSFER_COMPLETE", "transfer_request", id,
      req.ip || "unknown", req.headers["user-agent"],
      { prevStatus: t.status, heldAmount: t.heldAmount }, { reference: reference.trim() },
    );
  });

  res.json({ success: true });
});

// Admin rejects — refunds held funds if any
router.post("/transfers/:id/reject", async (req, res) => {
  const id = req.params["id"] as string;
  const { reason } = req.body as { reason?: string };
  if (!reason || reason.trim().length === 0) {
    res.status(400).json({ error: "Rejection reason is required" }); return;
  }
  await db.transaction(async (txn) => {
    const t = await lockTransfer(txn, id);
    if (["COMPLETED", "REJECTED", "CANCELLED"].includes(t.status)) {
      throw new HttpError(409, `Already ${t.status.toLowerCase()}`);
    }
    if (t.heldAmount) {
      const [wallet] = await txn
        .select()
        .from(walletsTable)
        .where(and(eq(walletsTable.userId, t.userId), eq(walletsTable.currency, t.sourceCurrency as "USDT" | "EUR" | "USD" | "GBP")));
      if (!wallet) throw new HttpError(500, "Failed to reject");
      const balances = await creditWallet(txn, wallet.id, t.heldAmount);
      await writeLedger(txn, {
        userId: t.userId,
        walletId: wallet.id,
        type: "REFUND",
        amount: t.heldAmount,
        currency: wallet.currency,
        ...balances,
        description: `Refund · transfer rejected`,
        metadata: { transferRequestId: id, reason: reason.trim(), refundedBy: req.user!.userId },
      });
    }
    await txn.update(transferRequestsTable).set({
      status: "REJECTED",
      rejectedAt: new Date(),
      rejectionReason: reason.trim(),
    }).where(eq(transferRequestsTable.id, id));
    await auditTx(
      txn, req.user!.userId, "TRANSFER_REJECT", "transfer_request", id,
      req.ip || "unknown", req.headers["user-agent"],
      { prevStatus: t.status, heldAmount: t.heldAmount }, { reason: reason.trim() },
    );
  });

  res.json({ success: true });
});



// ============================================================================
// Cards — admin queue + approve / decline / update lifecycle
// ============================================================================

router.get("/cards", async (req, res) => {
  const status = req.query["status"] as string | undefined;
  const conditions = [];
  if (status && status !== "ALL") {
    conditions.push(eq(cardApplicationsTable.status, status as "PENDING" | "APPROVED" | "SHIPPED" | "ACTIVE" | "SUSPENDED" | "CLOSED" | "DECLINED" | "EXPIRED"));
  }
  const rows = await db
    .select({
      card: cardApplicationsTable,
      user: {
        id: usersTable.id,
        email: usersTable.email,
        firstName: usersTable.firstName,
        lastName: usersTable.lastName,
        kycStatus: usersTable.kycStatus,
      },
    })
    .from(cardApplicationsTable)
    .innerJoin(usersTable, eq(usersTable.id, cardApplicationsTable.userId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(cardApplicationsTable.createdAt));

  res.json(rows.map((r) => ({
    ...mapCard(r.card),
    userEmail: r.user.email,
    userName: `${r.user.firstName} ${r.user.lastName}`.trim(),
    userKycStatus: r.user.kycStatus,
  })));
});

router.get("/cards/:id", async (req, res) => {
  const id = req.params["id"] as string;
  const [row] = await db
    .select({
      card: cardApplicationsTable,
      user: {
        id: usersTable.id,
        email: usersTable.email,
        firstName: usersTable.firstName,
        lastName: usersTable.lastName,
        kycStatus: usersTable.kycStatus,
      },
    })
    .from(cardApplicationsTable)
    .innerJoin(usersTable, eq(usersTable.id, cardApplicationsTable.userId))
    .where(eq(cardApplicationsTable.id, id))
    .limit(1);
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  res.json({
    ...mapCard(row.card),
    userEmail: row.user.email,
    userName: `${row.user.firstName} ${row.user.lastName}`.trim(),
    userKycStatus: row.user.kycStatus,
    partnerCardId: row.card.partnerCardId, // admin sees this
    reviewerNotes: row.card.reviewerNotes,
  });
});

// Approve — admin fills in card display data (last4, expiry, brand, partnerCardId)
router.post("/cards/:id/approve", async (req, res) => {
  const id = req.params["id"] as string;
  const { cardBrand, cardLast4, cardExpiry, partnerCardId, reviewerNotes } = req.body as {
    cardBrand?: string; cardLast4?: string; cardExpiry?: string;
    partnerCardId?: string; reviewerNotes?: string;
  };
  if (!cardBrand || !["VISA", "MASTERCARD"].includes(cardBrand)) {
    res.status(400).json({ error: "cardBrand must be VISA or MASTERCARD" }); return;
  }
  if (!cardLast4 || !/^\d{4}$/.test(cardLast4)) {
    res.status(400).json({ error: "cardLast4 must be exactly 4 digits" }); return;
  }
  if (!cardExpiry || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry)) {
    res.status(400).json({ error: "cardExpiry must be MM/YY" }); return;
  }
  if (!partnerCardId || !partnerCardId.trim()) {
    res.status(400).json({ error: "partnerCardId is required (from your BIN partner)" }); return;
  }

  const [card] = await db.select().from(cardApplicationsTable).where(eq(cardApplicationsTable.id, id)).limit(1);
  if (!card) { res.status(404).json({ error: "Not found" }); return; }
  if (card.status !== "PENDING") { res.status(409).json({ error: `Cannot approve from ${card.status}` }); return; }

  await db.update(cardApplicationsTable).set({
    status: "APPROVED",
    cardBrand,
    cardLast4,
    cardExpiry,
    partnerCardId: partnerCardId.trim(),
    reviewerNotes: reviewerNotes?.trim() || null,
    reviewedBy: req.user!.userId,
    reviewedAt: new Date(),
  }).where(eq(cardApplicationsTable.id, id));

  await logAudit(
    req.user!.userId, "CARD_APPROVE", "card_application", id,
    req.ip || "unknown", req.headers["user-agent"],
    null, { last4: cardLast4, brand: cardBrand },
  );
  res.json({ success: true });
});

// Decline
router.post("/cards/:id/decline", async (req, res) => {
  const id = req.params["id"] as string;
  const { reason, reviewerNotes } = req.body as { reason?: string; reviewerNotes?: string };
  if (!reason || !reason.trim()) {
    res.status(400).json({ error: "Decline reason is required" }); return;
  }
  const [card] = await db.select().from(cardApplicationsTable).where(eq(cardApplicationsTable.id, id)).limit(1);
  if (!card) { res.status(404).json({ error: "Not found" }); return; }
  if (card.status !== "PENDING") { res.status(409).json({ error: `Cannot decline from ${card.status}` }); return; }

  await db.update(cardApplicationsTable).set({
    status: "DECLINED",
    declineReason: reason.trim(),
    reviewerNotes: reviewerNotes?.trim() || null,
    reviewedBy: req.user!.userId,
    reviewedAt: new Date(),
  }).where(eq(cardApplicationsTable.id, id));

  await logAudit(
    req.user!.userId, "CARD_DECLINE", "card_application", id,
    req.ip || "unknown", req.headers["user-agent"],
    null, { reason: reason.trim() },
  );
  res.json({ success: true });
});

// Mark shipped
router.post("/cards/:id/mark-shipped", async (req, res) => {
  const id = req.params["id"] as string;
  const [card] = await db.select().from(cardApplicationsTable).where(eq(cardApplicationsTable.id, id)).limit(1);
  if (!card) { res.status(404).json({ error: "Not found" }); return; }
  if (card.status !== "APPROVED") { res.status(409).json({ error: `Cannot ship from ${card.status}` }); return; }
  await db.update(cardApplicationsTable).set({
    status: "SHIPPED",
    shippedAt: new Date(),
  }).where(eq(cardApplicationsTable.id, id));
  res.json({ success: true });
});

// Activate (user or admin action — for MVP admin does this manually after confirming card delivery)
router.post("/cards/:id/activate", async (req, res) => {
  const id = req.params["id"] as string;
  const [card] = await db.select().from(cardApplicationsTable).where(eq(cardApplicationsTable.id, id)).limit(1);
  if (!card) { res.status(404).json({ error: "Not found" }); return; }
  if (!["APPROVED", "SHIPPED"].includes(card.status)) { res.status(409).json({ error: `Cannot activate from ${card.status}` }); return; }
  await db.update(cardApplicationsTable).set({
    status: "ACTIVE",
    activatedAt: new Date(),
  }).where(eq(cardApplicationsTable.id, id));
  res.json({ success: true });
});

// Close permanently
router.post("/cards/:id/close", async (req, res) => {
  const id = req.params["id"] as string;
  const { reason } = req.body as { reason?: string };
  if (!reason || !reason.trim()) {
    res.status(400).json({ error: "Closure reason is required" }); return;
  }
  const [card] = await db.select().from(cardApplicationsTable).where(eq(cardApplicationsTable.id, id)).limit(1);
  if (!card) { res.status(404).json({ error: "Not found" }); return; }
  if (["CLOSED", "DECLINED", "EXPIRED"].includes(card.status)) { res.status(409).json({ error: `Already ${card.status.toLowerCase()}` }); return; }

  await db.update(cardApplicationsTable).set({
    status: "CLOSED",
    closedAt: new Date(),
    closureReason: reason.trim(),
  }).where(eq(cardApplicationsTable.id, id));

  await logAudit(
    req.user!.userId, "CARD_CLOSE", "card_application", id,
    req.ip || "unknown", req.headers["user-agent"],
    { prevStatus: card.status }, { reason: reason.trim() },
  );
  res.json({ success: true });
});



// ============================================================================
// Fee Schedule — admin CRUD
// ============================================================================
router.get("/fees", async (_req, res) => {
  const rows = await db
    .select()
    .from(feeScheduleTable)
    .orderBy(asc(feeScheduleTable.category), asc(feeScheduleTable.key));
  res.json(rows.map((r) => ({
    key: r.key,
    label: r.label,
    category: r.category,
    percentageRate: r.percentageRate,
    enabled: r.enabled,
    description: r.description,
    lastUpdatedBy: r.lastUpdatedBy,
    lastUpdatedAt: r.lastUpdatedAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
  })));
});

router.patch("/fees/:key", async (req, res) => {
  const key = req.params["key"] as string;
  const { percentageRate, enabled, description } = req.body ?? {};

  const [existing] = await db.select().from(feeScheduleTable).where(eq(feeScheduleTable.key, key)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Fee key not found" });
    return;
  }

  const updates: Record<string, unknown> = { lastUpdatedBy: req.user!.userId, lastUpdatedAt: new Date() };
  if (percentageRate !== undefined) {
    const rateNum = parseFloat(String(percentageRate));
    if (isNaN(rateNum) || rateNum < 0 || rateNum > 100) {
      res.status(400).json({ error: "percentageRate must be a number between 0 and 100" });
      return;
    }
    updates.percentageRate = rateNum.toFixed(3);
  }
  if (enabled !== undefined) updates.enabled = !!enabled;
  if (description !== undefined) updates.description = String(description).slice(0, 500) || null;

  const [updated] = await db
    .update(feeScheduleTable)
    .set(updates)
    .where(eq(feeScheduleTable.key, key))
    .returning();

  await logAudit(
    req.user!.userId,
    "UPDATE_FEE",
    "fee_schedule",
    key,
    req.ip ?? "",
    req.headers["user-agent"],
    { percentageRate: existing.percentageRate, enabled: existing.enabled, description: existing.description },
    { percentageRate: updated.percentageRate,  enabled: updated.enabled,  description: updated.description  },
  );

  res.json({
    key: updated.key,
    label: updated.label,
    category: updated.category,
    percentageRate: updated.percentageRate,
    enabled: updated.enabled,
    description: updated.description,
    lastUpdatedBy: updated.lastUpdatedBy,
    lastUpdatedAt: updated.lastUpdatedAt.toISOString(),
    createdAt: updated.createdAt.toISOString(),
  });
});



// Credits a user's balance inside the caller's transaction: spendable straight away,
// or held as pending (locked) until an admin releases it. Writes the transaction row
// and the CREDIT_BALANCE audit entry. Used by "Credit Balance" and "Create account".
async function creditUserInTx(txn: Tx, opts: {
  userId: string; currency: WalletCurrency; amount: string; source: string; pending: boolean;
  adminId: string; ip: string; userAgent: string | undefined;
}): Promise<string> {
  const { userId, currency, amount, source, pending } = opts;
  const [wallet] = usdAccountingOn()
    ? [await getUsdWallet(txn, userId)]
    : await txn
        .select()
        .from(walletsTable)
        .where(and(eq(walletsTable.userId, userId), eq(walletsTable.currency, currency)))
        .for("update")
        .limit(1);
  if (!wallet) throw new Error("WALLET_MISSING");

  let balanceBefore = wallet.balance;
  let balanceAfter = wallet.balance;
  if (pending) {
    await txn
      .update(walletsTable)
      .set({ lockedBalance: sql`${walletsTable.lockedBalance} + ${amount}::numeric(18,8)` })
      .where(eq(walletsTable.id, wallet.id));
  } else {
    ({ balanceBefore, balanceAfter } = await creditWallet(txn, wallet.id, amount));
  }

  const txId = generateId("txn");
  await txn.insert(transactionsTable).values({
    id: txId,
    userId,
    walletId: wallet.id,
    type: "DEPOSIT",
    status: pending ? "PENDING" : "COMPLETED",
    amount,
    currency,
    balanceBefore,
    balanceAfter,
    reference: `admin-credit-${txId}`,
    description: source,
    metadata: pending ? { pending: true, lockedAmount: amount, creditedBy: opts.adminId } : { creditedBy: opts.adminId },
    completedAt: pending ? null : new Date(),
  });

  await auditTx(txn, opts.adminId, "CREDIT_BALANCE", "user", userId, opts.ip, opts.userAgent, null, {
    currency, amount, source, pending, transactionId: txId,
  });

  return txId;
}

// ============================================================================
// Manual balance credit — admin-initiated, no user request required
// ============================================================================
router.post("/users/:userId/credit", async (req, res) => {
  const userId = req.params["userId"] as string;
  const { currency: requestedCurrency, amount: rawAmount, source, pending } = req.body ?? {};

  // Once USD accounting is on, every admin credit is in USD.
  const usd = usdAccountingOn();
  if (usd && requestedCurrency && requestedCurrency !== "USD") {
    res.status(400).json({ error: "Only USD credits are allowed while USD accounting is on" });
    return;
  }
  const currency: WalletCurrency = usd ? "USD" : requestedCurrency;
  if (!currency || !VALID_CURRENCIES.includes(currency)) {
    res.status(400).json({ error: `Unsupported currency: ${requestedCurrency}` });
    return;
  }
  // An exact decimal string, never a float: at most 8 decimals, like the wallet.
  const amount = typeof rawAmount === "number" ? String(rawAmount) : rawAmount;
  if (!isValidAmount(amount)) {
    res.status(400).json({ error: "Amount must be a positive number with at most 8 decimals" });
    return;
  }
  if (!source || typeof source !== "string" || !source.trim()) {
    res.status(400).json({ error: "Source is required — where is this credit coming from?" });
    return;
  }
  const isPending = !!pending;

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  let result: { transactionId: string } | null = null;

  await db.transaction(async (txn) => {
    const txId = await creditUserInTx(txn, {
      userId, currency, amount, source: source.trim(), pending: isPending,
      adminId: req.user!.userId, ip: req.ip ?? "", userAgent: req.headers["user-agent"],
    });
    result = { transactionId: txId };
  }).catch((err) => {
    if ((err as Error).message === "WALLET_MISSING") {
      res.status(500).json({ error: `${currency} wallet not found for this user` });
      return;
    }
    throw err;
  });

  if (!result) return; // wallet-missing case already responded

  res.status(201).json({ success: true, transactionId: (result as { transactionId: string }).transactionId, pending: isPending });
});

// ============================================================================
// Create an account — admin-initiated, optionally with an opening balance
// ============================================================================
// POST /api/admin/users { firstName, lastName, email, username?, openingBalance?, pending?, source? }
// Creates the user and their wallet, records any opening balance as an ordinary admin
// credit (pending or spendable) with its own audit entry, and issues a one-time
// "set your password" link (also emailed when email is set up). The account starts
// unverified: KYC is done the normal way.
const SET_PASSWORD_HOURS = 72;

router.post("/users", async (req, res) => {
  const b = req.body ?? {};
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const firstName = text(b.firstName, 60);
  const lastName = text(b.lastName, 60);
  const email = text(b.email, 200).toLowerCase();
  if (!firstName || !lastName) throw new HttpError(400, "First and last name are required");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new HttpError(400, "Enter a valid email address");

  const rawBalance = b.openingBalance === undefined || b.openingBalance === null ? "" : String(b.openingBalance).trim();
  const hasBalance = rawBalance !== "" && rawBalance !== "0";
  if (hasBalance && !isValidAmount(rawBalance)) throw new HttpError(400, "Opening balance must be a positive number with at most 8 decimals");
  const source = text(b.source, 300);
  if (hasBalance && !source) throw new HttpError(400, "Source is required for an opening balance: where is this money coming from?");
  const pending = b.pending === undefined ? true : !!b.pending;

  const [taken] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (taken) throw new HttpError(409, "An account with that email already exists");

  // Username: the one given, or one made from the email, kept unique.
  let username = text(b.username, 30).replace(/^@/, "");
  if (username && !/^[A-Za-z0-9_.]{3,30}$/.test(username)) throw new HttpError(400, "Username can use letters, numbers, dots and underscores (3–30)");
  if (username) {
    const [u] = await db.select({ id: usersTable.id }).from(usersTable).where(sql`lower(${usersTable.username}) = ${username.toLowerCase()}`).limit(1);
    if (u) throw new HttpError(409, "Username already taken");
  } else {
    const base = (email.split("@")[0] ?? "user").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20) || "user";
    for (let i = 0; i < 10 && !username; i++) {
      const candidate = i === 0 ? base : `${base}${Math.floor(1000 + Math.random() * 9000)}`;
      const [u] = await db.select({ id: usersTable.id }).from(usersTable).where(sql`lower(${usersTable.username}) = ${candidate}`).limit(1);
      if (!u) username = candidate;
    }
    if (!username) throw new HttpError(409, "Couldn't make a free username; please enter one");
  }

  // Nobody knows this password: the user sets their own through the link.
  const passwordHash = await hashPassword(randomBytes(32).toString("base64url") + "Aa1!");
  const userId = generateId("usr");
  const tokenId = generateId("rst") + randomBytes(16).toString("hex");
  const currency: WalletCurrency = usdAccountingOn() ? "USD" : "USDT";

  let transactionId: string | null = null;
  const created = await db.transaction(async (txn) => {
    const [user] = await txn.insert(usersTable).values({
      id: userId, email, passwordHash, username, firstName, lastName,
    }).returning();
    await createUserWallets(txn, userId);
    await auditTx(txn, req.user!.userId, "ADMIN_CREATE_USER", "user", userId, req.ip ?? "", req.headers["user-agent"], null, {
      email, username, openingBalance: hasBalance ? rawBalance : null, currency: hasBalance ? currency : null, pending: hasBalance ? pending : null,
    });
    if (hasBalance) {
      transactionId = await creditUserInTx(txn, {
        userId, currency, amount: rawBalance, source, pending,
        adminId: req.user!.userId, ip: req.ip ?? "", userAgent: req.headers["user-agent"],
      });
    }
    await txn.insert(passwordResetTokensTable).values({
      id: tokenId, userId, tokenHash: tokenId, used: false,
      expiresAt: new Date(Date.now() + SET_PASSWORD_HOURS * 3_600_000),
    });
    return user!;
  });

  const base = process.env["APP_BASE_URL"] || `${req.protocol}://${req.get("host")}`;
  const setPasswordUrl = `${base.replace(/\/$/, "")}/reset-password?token=${tokenId}`;

  void (async () => {
    try {
      await sendEmail("passwordResetUser", created.email, { userName: created.firstName, resetUrl: setPasswordUrl }, req.log);
    } catch (err) {
      req.log.warn({ err, userId }, "Set-password email not sent (is email set up?)");
    }
  })();

  res.status(201).json({
    user: mapUser(created),
    transactionId,
    openingBalance: hasBalance ? { amount: rawBalance, currency, pending } : null,
    setPasswordUrl,
    setPasswordExpiresHours: SET_PASSWORD_HOURS,
  });
});

// POST /api/admin/transactions/:id/release — move a pending admin credit into spendable balance
// Locks a pending admin credit and returns it. Anything else is refused.
async function lockPendingCredit(tx: Tx, id: string, verb: "release" | "cancel") {
  const [row] = await tx.select().from(transactionsTable).where(eq(transactionsTable.id, id)).for("update");
  if (!row) throw new HttpError(404, "Transaction not found");
  if (row.status !== "PENDING") throw new HttpError(409, `Cannot ${verb} a transaction in status ${row.status}`);
  // Only admin credits: a user's deposit has no verified amount until it is approved.
  const isUserDeposit = !!(row.metadata as Record<string, unknown> | null)?.["depositSessionId"];
  if (row.type !== "DEPOSIT" || isUserDeposit) {
    throw new HttpError(409, `Only pending admin credits can be ${verb === "release" ? "released" : "cancelled"}`);
  }
  return row;
}

router.post("/transactions/:id/release", async (req, res) => {
  const id = req.params["id"] as string;

  await db.transaction(async (txn) => {
    const tx = await lockPendingCredit(txn, id, "release");

    const { balanceBefore, balanceAfter } = await creditWallet(txn, tx.walletId, tx.amount);
    await txn
      .update(walletsTable)
      .set({ lockedBalance: sql`GREATEST(${walletsTable.lockedBalance} - ${tx.amount}::numeric(18,8), 0)` })
      .where(eq(walletsTable.id, tx.walletId));
    await txn
      .update(transactionsTable)
      .set({ status: "COMPLETED", balanceBefore, balanceAfter, completedAt: new Date() })
      .where(eq(transactionsTable.id, id));
    await auditTx(txn, req.user!.userId, "RELEASE_PENDING_CREDIT", "transaction", id, req.ip ?? "", req.headers["user-agent"], { status: "PENDING" }, { status: "COMPLETED" });
  });

  res.json({ success: true });
});

// POST /api/admin/transactions/:id/cancel — withdraw a pending admin credit that should not be paid.
// The money was only ever in locked_balance, so the spendable balance does not change.
router.post("/transactions/:id/cancel", async (req, res) => {
  const id = req.params["id"] as string;
  const { reason } = (req.body ?? {}) as { reason?: string };
  if (!reason || typeof reason !== "string" || !reason.trim()) {
    res.status(400).json({ error: "reason is required" });
    return;
  }

  await db.transaction(async (txn) => {
    const tx = await lockPendingCredit(txn, id, "cancel");
    await txn
      .update(walletsTable)
      .set({ lockedBalance: sql`GREATEST(${walletsTable.lockedBalance} - ${tx.amount}::numeric(18,8), 0)` })
      .where(eq(walletsTable.id, tx.walletId));
    await txn
      .update(transactionsTable)
      .set({ status: "CANCELLED", description: `${tx.description ?? "Admin credit"} · cancelled: ${reason.trim()}`, completedAt: new Date() })
      .where(eq(transactionsTable.id, id));
    await auditTx(txn, req.user!.userId, "CANCEL_PENDING_CREDIT", "transaction", id, req.ip ?? "", req.headers["user-agent"],
      { status: "PENDING", amount: tx.amount, currency: tx.currency }, { status: "CANCELLED", reason: reason.trim() });
  });

  res.json({ success: true });
});



// GET /api/admin/credits/pending — every pending DEPOSIT transaction, across all users
router.get("/credits/pending", async (_req, res) => {
  const rows = await db
    .select({
      transaction: transactionsTable,
      userEmail: usersTable.email,
      userFirstName: usersTable.firstName,
      userLastName: usersTable.lastName,
    })
    .from(transactionsTable)
    .innerJoin(usersTable, eq(usersTable.id, transactionsTable.userId))
    .where(and(
      eq(transactionsTable.status, "PENDING"),
      eq(transactionsTable.type, "DEPOSIT"),
      // User deposits are reviewed on the Deposits screen, not released from here.
      sql`${transactionsTable.metadata}->>'depositSessionId' IS NULL`,
    ))
    .orderBy(desc(transactionsTable.createdAt));

  res.json(rows.map((r) => ({
    id: r.transaction.id,
    userId: r.transaction.userId,
    userEmail: r.userEmail,
    userName: `${r.userFirstName} ${r.userLastName}`.trim(),
    currency: r.transaction.currency,
    amount: r.transaction.amount,
    description: r.transaction.description,
    createdAt: r.transaction.createdAt.toISOString(),
  })));
});

export default router;



