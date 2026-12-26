import { Router } from "express";
import { db } from "@workspace/db";
import {
  depositWalletsTable,
  withdrawalsTable,
  transactionsTable,
  walletsTable,
  usersTable,
} from "@workspace/db";
import { eq, and, desc, inArray, sql, count } from "drizzle-orm";
import speakeasy from "speakeasy";
import { requireAuth } from "../middlewares/requireAuth";
import { generateId, generateReference } from "../lib/id";
import { HttpError, debitWallet } from "../lib/money";
import { usdAccountingOn, getUsdWallet } from "../lib/usd";
import { sendEmail } from "@workspace/email";
import { appBaseUrl } from "../lib/appUrl";

const router = Router();
const MAX_PENDING_PER_USER = 3;

function isValidAmount(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  if (!/^[0-9]+(\.[0-9]+)?$/.test(raw)) return false;
  return parseFloat(raw) > 0;
}

function mapWithdrawal(w: typeof withdrawalsTable.$inferSelect) {
  return {
    id: w.id,
    status: w.status,
    asset: w.asset,
    network: w.network,
    destinationAddress: w.destinationAddress,
    amount: w.amount,
    reference: w.reference,
    transactionId: w.transactionId ?? null,
    adminNotes: w.adminNotes ?? null,
    rejectionReason: w.rejectionReason ?? null,
    txHash: w.txHash ?? null,
    processedAt: w.processedAt?.toISOString() ?? null,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  };
}

// GET /api/withdrawals/assets — assets user can withdraw, with their tier's cap
router.get("/assets", requireAuth, async (req, res) => {
  const [user] = await db
    .select({ kycStatus: usersTable.kycStatus, twoFactorEnabled: usersTable.twoFactorEnabled })
    .from(usersTable)
    .where(eq(usersTable.id, req.user!.userId))
    .limit(1);

  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }

  const isVerified = user.kycStatus === "APPROVED";

  const wallets = await db
    .select()
    .from(depositWalletsTable)
    .where(eq(depositWalletsTable.isActive, true));

  res.json(
    wallets.map((w) => {
      const maxPerTx = isVerified ? w.maxWithdrawPerTxVerified : w.maxWithdrawPerTxUnverified;
      return {
        asset: w.asset,
        network: w.network,
        label: w.label ?? null,
        withdrawEnabled: w.withdrawEnabled,
        maxPerTx: maxPerTx ?? null,
        minWithdraw: w.minDeposit, // reuse min from same row for now
      };
    }),
  );
});

// GET /api/withdrawals — user's own list
router.get("/", requireAuth, async (req, res) => {
  const rows = await db
    .select()
    .from(withdrawalsTable)
    .where(eq(withdrawalsTable.userId, req.user!.userId))
    .orderBy(desc(withdrawalsTable.createdAt))
    .limit(50);
  res.json(rows.map(mapWithdrawal));
});

// GET /api/withdrawals/:id
router.get("/:id", requireAuth, async (req, res) => {
  const [row] = await db
    .select()
    .from(withdrawalsTable)
    .where(
      and(
        eq(withdrawalsTable.id, req.params["id"] as string),
        eq(withdrawalsTable.userId, req.user!.userId),
      ),
    )
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }

  res.json(mapWithdrawal(row));
});

// POST /api/withdrawals — create
router.post("/", requireAuth, async (req, res) => {
  const { asset, network, destinationAddress, amount, totpCode } = req.body as {
    asset?: string;
    network?: string;
    destinationAddress?: string;
    amount?: string;
    totpCode?: string | null;
  };

  if (!asset || !network || !destinationAddress || !amount) {
    res.status(400).json({ error: "asset, network, destinationAddress, and amount are required" });
    return;
  }
  if (!isValidAmount(amount)) {
    res.status(400).json({ error: "amount must be a positive numeric string" });
    return;
  }

  // Load user with 2FA secret
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, req.user!.userId))
    .limit(1);
  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }

  // 2FA validation
  let warningNoTwoFactor = false;
  if (user.twoFactorEnabled) {
    if (!totpCode || typeof totpCode !== "string") {
      res.status(401).json({ error: "Two-factor code required" });
      return;
    }
    if (!user.twoFactorSecret) {
      res.status(500).json({ error: "Account in inconsistent 2FA state — contact support" });
      return;
    }
    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: "base32",
      token: totpCode,
      window: 1,
    });
    if (!verified) {
      res.status(401).json({ error: "Invalid two-factor code" });
      return;
    }
  } else {
    warningNoTwoFactor = true;
  }

  // Asset/network lookup
  const [walletConfig] = await db
    .select()
    .from(depositWalletsTable)
    .where(
      and(
        eq(depositWalletsTable.asset, asset),
        eq(depositWalletsTable.network, network),
        eq(depositWalletsTable.isActive, true),
      ),
    )
    .limit(1);

  if (!walletConfig) {
    res.status(400).json({ error: "Asset/network not available" });
    return;
  }
  if (!walletConfig.withdrawEnabled) {
    res.status(403).json({ error: "Withdrawals are disabled for this asset/network" });
    return;
  }

  // KYC tier check
  const isVerified = user.kycStatus === "APPROVED";
  const cap = isVerified ? walletConfig.maxWithdrawPerTxVerified : walletConfig.maxWithdrawPerTxUnverified;

  if (!isVerified && cap === null) {
    res.status(403).json({ error: "KYC verification required to withdraw" });
    return;
  }

  const amountNum = parseFloat(amount);
  if (cap !== null && amountNum > parseFloat(cap)) {
    res.status(400).json({
      error: `Amount exceeds your per-transaction limit of ${cap} ${asset}. ${!isVerified ? "Complete KYC verification to raise this limit." : ""}`.trim(),
    });
    return;
  }

  // Pending cap check
  const [pendingCountRow] = await db
    .select({ c: count() })
    .from(withdrawalsTable)
    .where(
      and(
        eq(withdrawalsTable.userId, user.id),
        eq(withdrawalsTable.status, "PENDING"),
      ),
    );
  if (Number(pendingCountRow?.c ?? 0) >= MAX_PENDING_PER_USER) {
    res.status(400).json({ error: `You have ${MAX_PENDING_PER_USER} pending withdrawals already. Wait for them to be processed.` });
    return;
  }

  // Atomic balance check + debit + insert
  const withdrawalId = generateId("wd");
  const txId = generateId("tx");
  const reference = generateReference();

  // Once USD accounting is on, the amount the user enters is read as US dollars
  // and taken from the USD wallet; the admin pays out the equivalent asset.
  // The screens and the approval workflow are unchanged.
  if (usdAccountingOn()) {
    await db.transaction(async (txn) => {
      const wallet = await getUsdWallet(txn, user.id);
      const debited = await debitWallet(txn, wallet.id, amount);
      if (!debited) throw new HttpError(402, "Insufficient balance");
      await txn.insert(transactionsTable).values({
        id: txId,
        userId: user.id,
        walletId: wallet.id,
        type: "WITHDRAWAL",
        status: "PENDING",
        amount,
        currency: "USD",
        ...debited,
        reference,
        description: `Withdrawal · ${asset} on ${network}`,
        metadata: { asset, network, destinationAddress, amountUsd: amount },
      });
      await txn.insert(withdrawalsTable).values({
        id: withdrawalId,
        userId: user.id,
        status: "PENDING",
        asset,
        network,
        destinationAddress,
        amount,
        reference,
        transactionId: txId,
      });
    });
  } else try {
    await db.transaction(async (txn) => {
      // Lock the user's USDT wallet row
      const [wallet] = await txn
        .select()
        .from(walletsTable)
        .where(and(eq(walletsTable.userId, user.id), eq(walletsTable.currency, "USDT")))
        .for("update")
        .limit(1);

      if (!wallet) throw new Error("WALLET_MISSING");

      const balanceBefore = wallet.balance;
      const balanceBeforeNum = parseFloat(balanceBefore);
      if (amountNum > balanceBeforeNum) throw new Error("INSUFFICIENT_BALANCE");

      const balanceAfter = (balanceBeforeNum - amountNum).toFixed(8);

      // Create the transactions row (debit, PENDING)
      await txn.insert(transactionsTable).values({
        id: txId,
        userId: user.id,
        walletId: wallet.id,
        type: "WITHDRAWAL",
        status: "PENDING",
        amount: amount,
        currency: "USDT",
        balanceBefore,
        balanceAfter,
        reference,
        description: `Withdrawal · ${asset} on ${network}`,
        metadata: { asset, network, destinationAddress },
      });

      // Debit the wallet
      await txn
        .update(walletsTable)
        .set({ balance: balanceAfter })
        .where(eq(walletsTable.id, wallet.id));

      // Create the withdrawal
      await txn.insert(withdrawalsTable).values({
        id: withdrawalId,
        userId: user.id,
        status: "PENDING",
        asset,
        network,
        destinationAddress,
        amount,
        reference,
        transactionId: txId,
      });
    });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "WALLET_MISSING") {
      res.status(500).json({ error: "USDT wallet missing — contact support" });
      return;
    }
    if (msg === "INSUFFICIENT_BALANCE") {
      res.status(402).json({ error: "Insufficient balance" });
      return;
    }
    req.log.error({ err }, "Withdrawal creation failed");
    res.status(500).json({ error: "Failed to create withdrawal" });
    return;
  }

  // Fire-and-forget admin notification
  void (async () => {
    try {
      const admins = await db
        .select({ email: usersTable.email })
        .from(usersTable)
        .where(
          and(
            inArray(usersTable.role, ["ADMIN", "SUPER_ADMIN"]),
            eq(usersTable.isActive, true),
          ),
        );

      const adminUrl = `${appBaseUrl()}/admin/withdrawals`;
      const userName = `${user.firstName} ${user.lastName}`.trim();

      for (const admin of admins) {
        await sendEmail(
          "withdrawalPendingAdmin",
          admin.email,
          {
            userName,
            userEmail: user.email,
            asset,
            network,
            destinationAddress,
            amount,
            reference,
            withdrawalId,
            submittedAt: new Date(),
            adminUrl,
          },
          req.log,
        );
      }
    } catch (err) {
      req.log.error({ err }, "Failed to send admin withdrawal notification");
    }
  })();

  // Fetch the row to return
  const [created] = await db.select().from(withdrawalsTable).where(eq(withdrawalsTable.id, withdrawalId)).limit(1);

  res.status(201).json({
    withdrawal: created ? mapWithdrawal(created) : null,
    warningNoTwoFactor,
  });
});

export { mapWithdrawal };
export default router;
