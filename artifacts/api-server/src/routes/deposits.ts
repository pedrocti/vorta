import { Router } from "express";
import { db } from "@workspace/db";
import {
  depositWalletsTable,
  depositSessionsTable,
  transactionsTable,
  walletsTable,
  usersTable,
} from "@workspace/db";
import { eq, and, desc, inArray } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { HttpError } from "../lib/money";
import { usdAccountingOn, getUsdWallet } from "../lib/usd";
import { generateId, generateReference } from "../lib/id";
import { sendEmail } from "@workspace/email";
import QRCode from "qrcode";
import { appBaseUrl } from "../lib/appUrl";

const router = Router();

const SESSION_TTL_MS = 60 * 60 * 1000; // 60 minutes

function mapDepositSession(
  s: typeof depositSessionsTable.$inferSelect,
  extra?: { qrData?: string; minDeposit?: string; confirmationsRequired?: number },
) {
  return {
    id: s.id,
    asset: s.asset,
    network: s.network,
    address: s.address,
    status: s.status,
    transactionId: s.transactionId ?? null,
    userConfirmedAt: s.userConfirmedAt?.toISOString() ?? null,
    expiresAt: s.expiresAt.toISOString(),
    createdAt: s.createdAt.toISOString(),
    qrData: extra?.qrData ?? "",
    minDeposit: extra?.minDeposit ?? "0",
    confirmationsRequired: extra?.confirmationsRequired ?? 1,
  };
}

async function buildQrDataUrl(asset: string, address: string): Promise<string> {
  const uri = `${asset.toLowerCase()}:${address}`;
  try {
    return await QRCode.toDataURL(uri, { margin: 1, width: 320 });
  } catch {
    return "";
  }
}

async function maybeExpire(
  s: typeof depositSessionsTable.$inferSelect,
): Promise<typeof depositSessionsTable.$inferSelect> {
  if (s.status === "ACTIVE" && s.expiresAt.getTime() < Date.now()) {
    const [updated] = await db
      .update(depositSessionsTable)
      .set({ status: "EXPIRED" })
      .where(eq(depositSessionsTable.id, s.id))
      .returning();
    return updated ?? s;
  }
  return s;
}

// GET /api/deposits/wallets
router.get("/wallets", requireAuth, async (_req, res) => {
  const wallets = await db
    .select()
    .from(depositWalletsTable)
    .where(eq(depositWalletsTable.isActive, true));

  res.json(
    wallets.map((w) => ({
      asset: w.asset,
      network: w.network,
      label: w.label ?? null,
      minDeposit: w.minDeposit,
    })),
  );
});

// GET /api/deposits/sessions
router.get("/sessions", requireAuth, async (req, res) => {
  const rows = await db
    .select()
    .from(depositSessionsTable)
    .where(eq(depositSessionsTable.userId, req.user!.userId))
    .orderBy(desc(depositSessionsTable.createdAt))
    .limit(20);

  const updated = await Promise.all(rows.map(maybeExpire));
  res.json(updated.map((s) => mapDepositSession(s)));
});

// POST /api/deposits/sessions
router.post("/sessions", requireAuth, async (req, res) => {
  const { asset, network } = req.body as { asset?: string; network?: string };
  if (!asset || !network) {
    res.status(400).json({ error: "asset and network are required" });
    return;
  }

  const [wallet] = await db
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

  if (!wallet) {
    res.status(400).json({ error: "Asset/network not available for deposit" });
    return;
  }

  const id = generateId("ds");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const [session] = await db
    .insert(depositSessionsTable)
    .values({
      id,
      userId: req.user!.userId,
      walletId: wallet.id,
      asset: wallet.asset,
      network: wallet.network,
      address: wallet.address,
      status: "ACTIVE",
      expiresAt,
    })
    .returning();

  const qrData = await buildQrDataUrl(wallet.asset, wallet.address);
  res.status(201).json(
    mapDepositSession(session, {
      qrData,
      minDeposit: wallet.minDeposit,
      confirmationsRequired: wallet.confirmationsRequired,
    }),
  );
});

// GET /api/deposits/sessions/:id
router.get("/sessions/:id", requireAuth, async (req, res) => {
  const [row] = await db
    .select()
    .from(depositSessionsTable)
    .where(
      and(
        eq(depositSessionsTable.id, req.params["id"] as string),
        eq(depositSessionsTable.userId, req.user!.userId),
      ),
    )
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  const session = await maybeExpire(row);

  const [wallet] = await db
    .select()
    .from(depositWalletsTable)
    .where(eq(depositWalletsTable.id, session.walletId))
    .limit(1);

  const qrData = await buildQrDataUrl(session.asset, session.address);
  res.json(
    mapDepositSession(session, {
      qrData,
      minDeposit: wallet?.minDeposit ?? "0",
      confirmationsRequired: wallet?.confirmationsRequired ?? 1,
    }),
  );
});

// POST /api/deposits/sessions/:id/cancel
router.post("/sessions/:id/cancel", requireAuth, async (req, res) => {
  const [row] = await db
    .select()
    .from(depositSessionsTable)
    .where(
      and(
        eq(depositSessionsTable.id, req.params["id"] as string),
        eq(depositSessionsTable.userId, req.user!.userId),
      ),
    )
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  if (row.status !== "ACTIVE") {
    res.status(409).json({ error: `Session cannot be cancelled (status: ${row.status})` });
    return;
  }

  const cancelled = await db
    .update(depositSessionsTable)
    .set({ status: "CANCELLED" })
    .where(and(eq(depositSessionsTable.id, row.id), eq(depositSessionsTable.status, row.status)))
    .returning({ id: depositSessionsTable.id });
  if (!cancelled.length) throw new HttpError(409, "Session changed. Refresh and try again.");

  res.json({ success: true, message: "Session cancelled" });
});

// POST /api/deposits/sessions/:id/confirm-sent
router.post("/sessions/:id/confirm-sent", requireAuth, async (req, res) => {
  const body = (req.body ?? {}) as { txHash?: string | null; note?: string | null };
  const txHash = body.txHash ?? null;
  const note = body.note ?? null;

  const [row] = await db
    .select()
    .from(depositSessionsTable)
    .where(
      and(
        eq(depositSessionsTable.id, req.params["id"] as string),
        eq(depositSessionsTable.userId, req.user!.userId),
      ),
    )
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  if (row.status === "CONFIRMED") {
    res.status(409).json({ error: "Session already confirmed" });
    return;
  }

  if (row.status === "CANCELLED") {
    res.status(409).json({ error: "Session was cancelled" });
    return;
  }

  // Soft-expire policy: EXPIRED sessions may still confirm (funds-may-still-arrive).

  // The pending deposit is a zero-amount placeholder on the wallet it will be
  // credited to: USD once USD accounting is on, USDT until then.
  const usd = usdAccountingOn();
  const [legacyWallet] = usd
    ? [undefined]
    : await db
        .select()
        .from(walletsTable)
        .where(and(eq(walletsTable.userId, req.user!.userId), eq(walletsTable.currency, "USDT")))
        .limit(1);

  if (!usd && !legacyWallet) {
    res.status(500).json({ error: "User USDT wallet missing — contact support" });
    return;
  }

  const txId = generateId("tx");
  const reference = generateReference();
  const now = new Date();

  await db.transaction(async (tx) => {
    // Lock the session so two confirmations can't each create a deposit.
    const [current] = await tx
      .select({ status: depositSessionsTable.status })
      .from(depositSessionsTable)
      .where(eq(depositSessionsTable.id, row.id))
      .for("update");
    if (current?.status === "CONFIRMED") throw new HttpError(409, "Session already confirmed");
    if (current?.status === "CANCELLED") throw new HttpError(409, "Session was cancelled");

    const creditWallet = usd ? await getUsdWallet(tx, req.user!.userId) : legacyWallet!;
    await tx.insert(transactionsTable).values({
      id: txId,
      userId: req.user!.userId,
      walletId: creditWallet.id,
      type: "DEPOSIT",
      status: "PENDING",
      amount: "0",
      currency: creditWallet.currency,
      balanceBefore: creditWallet.balance,
      balanceAfter: creditWallet.balance,
      reference,
      description: `Pending deposit · ${row.asset} on ${row.network}`,
      metadata: {
        depositSessionId: row.id,
        asset: row.asset,
        network: row.network,
        address: row.address,
        txHash,
        userNote: note,
      },
    });

    await tx
      .update(depositSessionsTable)
      .set({
        status: "CONFIRMED",
        transactionId: txId,
        userConfirmedAt: now,
      })
      .where(eq(depositSessionsTable.id, row.id));
  });

  // Fire-and-forget admin notifications.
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

      const [user] = await db
        .select({
          firstName: usersTable.firstName,
          lastName: usersTable.lastName,
          email: usersTable.email,
        })
        .from(usersTable)
        .where(eq(usersTable.id, req.user!.userId))
        .limit(1);

      const userName = user
        ? `${user.firstName} ${user.lastName}`.trim()
        : req.user!.email;
      const userEmail = user?.email ?? req.user!.email;
      const adminUrl = `${appBaseUrl()}/admin/deposits`;

      for (const admin of admins) {
        await sendEmail(
          "depositPendingAdmin",
          admin.email,
          {
            userName,
            userEmail,
            asset: row.asset,
            network: row.network,
            address: row.address,
            sessionId: row.id,
            confirmedAt: now,
            txHash,
            userNote: note,
            adminUrl,
          },
          req.log,
        );
      }
    } catch (err) {
      req.log.error({ err }, "Failed to send admin deposit notifications");
    }
  })();

  const [updated] = await db
    .select()
    .from(depositSessionsTable)
    .where(eq(depositSessionsTable.id, row.id))
    .limit(1);

  res.json(mapDepositSession(updated ?? row, {}));
});

export { mapDepositSession };
export default router;
