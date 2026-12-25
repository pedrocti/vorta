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
  const wallets = await db
    .select()
    .from(walletsTable)
    .where(eq(walletsTable.userId, req.user!.userId));

  const recentTransactions = await db
    .select()
    .from(transactionsTable)
    .where(eq(transactionsTable.userId, req.user!.userId))
    .orderBy(desc(transactionsTable.createdAt))
    .limit(8);

  const pendingTransactions = await db
    .select()
    .from(transactionsTable)
    .where(and(eq(transactionsTable.userId, req.user!.userId), eq(transactionsTable.status, "PENDING")))
    .orderBy(desc(transactionsTable.createdAt));

  const usdtWallet = wallets.find((w) => w.currency === "USDT");
  const totalBalanceUsdt = usdtWallet?.balance ?? "0";
  const totalLockedUsdt = usdtWallet?.lockedBalance ?? "0";

  res.json({
    wallets: wallets.map(mapWallet),
    recentTransactions: recentTransactions.map(mapTransaction),
    pendingTransactions: pendingTransactions.map(mapTransaction),
    totalBalanceUsdt,
    totalLockedUsdt,
    overview: await buildOverview(req.user!.userId, wallets),
  });
});

export default router;
