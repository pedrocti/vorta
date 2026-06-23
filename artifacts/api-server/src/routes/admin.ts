import { Router } from "express";
import { db } from "@workspace/db";
import {
  usersTable,
  walletsTable,
  transactionsTable,
  kycDocumentsTable,
  auditLogsTable,
} from "@workspace/db";
import { eq, and, desc, like, sql, or } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { requireAdmin } from "../middlewares/requireAuth";
import { mapWallet, mapTransaction } from "./wallets";
import { mapKycDocument } from "./kyc";
import { mapUser } from "./auth";
import { generateId } from "../lib/id";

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
  await db.insert(auditLogsTable).values({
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

  const [aumResult] = await db.select({ total: sql<string>`COALESCE(SUM(balance::numeric), 0)` }).from(walletsTable).where(eq(walletsTable.currency, "USDT"));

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

export default router;
