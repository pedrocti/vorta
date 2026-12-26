import { Router } from "express";
import { db } from "@workspace/db";
import { walletsTable, transactionsTable } from "@workspace/db";
import { eq, desc, and } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { mapWallet, mapTransaction } from "./wallets";
import { buildOverview } from "../lib/overview";

const router = Router();

// GET /api/dashboard/summary
router.get("/summary", requireAuth, async (req, res) => {
  const userId = req.user!.userId;
  // Independent lookups run together: each database round trip costs the full
  // network delay between Railway and the database, so waiting in line adds up.
  const walletsQ = db.select().from(walletsTable).where(eq(walletsTable.userId, userId));
  const [wallets, recentTransactions, pendingTransactions, overview] = await Promise.all([
    walletsQ,
    db.select().from(transactionsTable)
      .where(eq(transactionsTable.userId, userId))
      .orderBy(desc(transactionsTable.createdAt))
      .limit(8),
    db.select().from(transactionsTable)
      .where(and(eq(transactionsTable.userId, userId), eq(transactionsTable.status, "PENDING")))
      .orderBy(desc(transactionsTable.createdAt)),
    walletsQ.then((w) => buildOverview(userId, w)),
  ]);

  const usdtWallet = wallets.find((w) => w.currency === "USDT");
  res.json({
    wallets: wallets.map(mapWallet),
    recentTransactions: recentTransactions.map(mapTransaction),
    pendingTransactions: pendingTransactions.map(mapTransaction),
    totalBalanceUsdt: usdtWallet?.balance ?? "0",
    totalLockedUsdt: usdtWallet?.lockedBalance ?? "0",
    overview,
  });
});

export default router;
