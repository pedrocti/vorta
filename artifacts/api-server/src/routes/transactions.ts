import { Router } from "express";
import { db } from "@workspace/db";
import { transactionsTable } from "@workspace/db";
import { eq, and, desc, sql, SQL } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { mapTransaction } from "./wallets";

const router = Router();

// GET /api/transactions
router.get("/", requireAuth, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(100, parseInt(req.query.limit as string) || 20);
  const offset = (page - 1) * limit;
  const { currency, type, status } = req.query;

  const conditions: SQL[] = [eq(transactionsTable.userId, req.user!.userId)];
  if (currency) conditions.push(eq(transactionsTable.currency, currency as "USDT" | "EUR" | "USD" | "GBP"));
  if (type) conditions.push(eq(transactionsTable.type, type as typeof transactionsTable.$inferSelect["type"]));
  if (status) conditions.push(eq(transactionsTable.status, status as typeof transactionsTable.$inferSelect["status"]));

  const whereClause = and(...conditions);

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

// GET /api/transactions/:id
router.get("/:id", requireAuth, async (req, res) => {
  const [tx] = await db
    .select()
    .from(transactionsTable)
    .where(
      and(
        eq(transactionsTable.id, req.params["id"] as string),
        eq(transactionsTable.userId, req.user!.userId)
      )
    )
    .limit(1);

  if (!tx) {
    res.status(404).json({ error: "Transaction not found" });
    return;
  }

  res.json(mapTransaction(tx));
});

export default router;
