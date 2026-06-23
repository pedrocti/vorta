import { Router } from "express";
import { db } from "@workspace/db";
import { walletsTable, transactionsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

function mapWallet(w: typeof walletsTable.$inferSelect) {
  return {
    id: w.id,
    userId: w.userId,
    currency: w.currency,
    balance: w.balance,
    lockedBalance: w.lockedBalance,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  };
}

function mapTransaction(t: typeof transactionsTable.$inferSelect) {
  return {
    id: t.id,
    userId: t.userId,
    walletId: t.walletId,
    type: t.type,
    status: t.status,
    amount: t.amount,
    currency: t.currency,
    balanceBefore: t.balanceBefore,
    balanceAfter: t.balanceAfter,
    reference: t.reference,
    description: t.description ?? null,
    createdAt: t.createdAt.toISOString(),
    completedAt: t.completedAt?.toISOString() ?? null,
  };
}

// GET /api/wallets
router.get("/", requireAuth, async (req, res) => {
  const wallets = await db
    .select()
    .from(walletsTable)
    .where(eq(walletsTable.userId, req.user!.userId));

  res.json(wallets.map(mapWallet));
});

// GET /api/wallets/:currency
router.get("/:currency", requireAuth, async (req, res) => {
  const [wallet] = await db
    .select()
    .from(walletsTable)
    .where(
      and(
        eq(walletsTable.userId, req.user!.userId),
        eq(walletsTable.currency, req.params.currency as "USDT" | "NGN" | "USD" | "GBP")
      )
    )
    .limit(1);

  if (!wallet) {
    res.status(404).json({ error: "Wallet not found" });
    return;
  }

  res.json(mapWallet(wallet));
});

// GET /api/dashboard/summary
router.get("/dashboard/summary", requireAuth, async (req, res) => {
  const wallets = await db
    .select()
    .from(walletsTable)
    .where(eq(walletsTable.userId, req.user!.userId));

  const recentTransactions = await db
    .select()
    .from(transactionsTable)
    .where(eq(transactionsTable.userId, req.user!.userId))
    .orderBy(desc(transactionsTable.createdAt))
    .limit(5);

  const usdtWallet = wallets.find((w) => w.currency === "USDT");
  const totalBalanceUsdt = usdtWallet?.balance ?? "0";

  res.json({
    wallets: wallets.map(mapWallet),
    recentTransactions: recentTransactions.map(mapTransaction),
    totalBalanceUsdt,
  });
});

export { mapWallet, mapTransaction };
export default router;
