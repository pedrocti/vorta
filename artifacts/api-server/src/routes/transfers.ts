import { Router } from "express";
import { db } from "@workspace/db";
import {
  transferRequestsTable,
  walletsTable,
  usersTable,
} from "@workspace/db";
import { eq, and, desc, inArray } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { generateId } from "../lib/id";
import { sendEmail } from "@workspace/email";

const router = Router();

const VALID_DEST_TYPES = new Set(["INTERNAL_USER", "CRYPTO_WALLET", "BANK_WIRE", "ACH", "SEPA_INTERNATIONAL", "ONLINE_PAYMENT"]);
export const VALID_CURRENCIES = ["USDT", "EUR", "USD", "GBP"] as const;
export type WalletCurrency = typeof VALID_CURRENCIES[number];

function mapTransfer(t: typeof transferRequestsTable.$inferSelect) {
  return {
    id: t.id,
    userId: t.userId,
    sourceCurrency: t.sourceCurrency,
    sourceAmount: t.sourceAmount,
    destinationType: t.destinationType,
    destinationDetails: t.destinationDetails,
    status: t.status,
    quotedFee: t.quotedFee,
    quotedTotal: t.quotedTotal,
    quotedAt: t.quotedAt?.toISOString() ?? null,
    quoteNotes: t.quoteNotes,
    heldAmount: t.heldAmount,
    heldAt: t.heldAt?.toISOString() ?? null,
    assignedAdminId: t.assignedAdminId,
    processingStartedAt: t.processingStartedAt?.toISOString() ?? null,
    completedAt: t.completedAt?.toISOString() ?? null,
    fulfillmentReference: t.fulfillmentReference,
    fulfillmentNotes: t.fulfillmentNotes,
    rejectedAt: t.rejectedAt?.toISOString() ?? null,
    rejectionReason: t.rejectionReason,
    cancelledAt: t.cancelledAt?.toISOString() ?? null,
    userMemo: t.userMemo,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

// POST /api/transfers — user submits a new transfer request
router.post("/", requireAuth, async (req, res) => {
  const {
    sourceCurrency, sourceAmount, destinationType, destinationDetails, userMemo,
  } = req.body as {
    sourceCurrency?: string; sourceAmount?: string;
    destinationType?: string; destinationDetails?: unknown; userMemo?: string;
  };

  if (!sourceCurrency || typeof sourceCurrency !== "string") {
    res.status(400).json({ error: "Source currency is required" }); return;
  }
  if (!sourceAmount || !/^[0-9]+(\.[0-9]+)?$/.test(sourceAmount) || parseFloat(sourceAmount) <= 0) {
    res.status(400).json({ error: "Valid positive source amount required" }); return;
  }
  if (!destinationType || !VALID_DEST_TYPES.has(destinationType)) {
    res.status(400).json({ error: "Valid destination type is required" }); return;
  }
  if (!destinationDetails || typeof destinationDetails !== "object") {
    res.status(400).json({ error: "Destination details are required" }); return;
  }

  // Check user has a wallet with enough balance for the base amount
  // (fee is added later by admin, so we only verify base amount here)
  const currencyUpper = sourceCurrency.toUpperCase() as WalletCurrency;
  if (!VALID_CURRENCIES.includes(currencyUpper)) {
    res.status(400).json({ error: `Unsupported currency: ${sourceCurrency}. Supported: ${VALID_CURRENCIES.join(", ")}` }); return;
  }

  // ==========================================================================
  // INTERNAL_USER special case — atomic user-to-user transfer, no admin needed
  // ==========================================================================
  if (destinationType === "INTERNAL_USER") {
    const dd = destinationDetails as { recipientEmail?: string; note?: string };
    if (!dd.recipientEmail || typeof dd.recipientEmail !== "string") {
      res.status(400).json({ error: "Recipient email is required" }); return;
    }
    const recipientEmail = dd.recipientEmail.trim().toLowerCase();

    const [recipient] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, recipientEmail))
      .limit(1);
    if (!recipient) {
      res.status(404).json({ error: "No Vorta user found with that email address" }); return;
    }
    if (recipient.id === req.user!.userId) {
      res.status(400).json({ error: "You cannot send to yourself" }); return;
    }
    if (recipient.kycStatus !== "APPROVED") {
      res.status(403).json({ error: "Recipient must be KYC verified to receive transfers" }); return;
    }
    const [sender] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
    if (!sender || sender.kycStatus !== "APPROVED") {
      res.status(403).json({ error: "You must be KYC verified to send internal transfers" }); return;
    }

    let createdTransfer: typeof transferRequestsTable.$inferSelect | null = null;
    try {
      await db.transaction(async (txn) => {
        const [senderWallet] = await txn
          .select()
          .from(walletsTable)
          .where(and(eq(walletsTable.userId, req.user!.userId), eq(walletsTable.currency, currencyUpper)))
          .for("update")
          .limit(1);
        if (!senderWallet) throw new Error("SENDER_WALLET_MISSING");
        if (parseFloat(senderWallet.balance) < parseFloat(sourceAmount)) throw new Error("INSUFFICIENT_FUNDS");

        let [recipientWallet] = await txn
          .select()
          .from(walletsTable)
          .where(and(eq(walletsTable.userId, recipient.id), eq(walletsTable.currency, currencyUpper)))
          .for("update")
          .limit(1);
        if (!recipientWallet) {
          [recipientWallet] = await txn.insert(walletsTable).values({
            id: generateId("wal"),
            userId: recipient.id,
            currency: currencyUpper,
            balance: "0",
          }).returning();
        }

        const newSenderBalance = (parseFloat(senderWallet.balance) - parseFloat(sourceAmount)).toFixed(8);
        const newRecipientBalance = (parseFloat(recipientWallet.balance) + parseFloat(sourceAmount)).toFixed(8);
        await txn.update(walletsTable).set({ balance: newSenderBalance }).where(eq(walletsTable.id, senderWallet.id));
        await txn.update(walletsTable).set({ balance: newRecipientBalance }).where(eq(walletsTable.id, recipientWallet.id));

        const now = new Date();
        [createdTransfer] = await txn.insert(transferRequestsTable).values({
          id: generateId("tfr"),
          userId: req.user!.userId,
          sourceCurrency: currencyUpper,
          sourceAmount,
          destinationType: "INTERNAL_USER",
          destinationDetails: {
            recipientEmail,
            recipientUserId: recipient.id,
            recipientName: `${recipient.firstName ?? ""} ${recipient.lastName ?? ""}`.trim() || recipient.email,
            note: dd.note?.trim() || null,
          },
          status: "COMPLETED",
          quotedFee: "0",
          quotedTotal: sourceAmount,
          quotedAt: now,
          heldAmount: sourceAmount,
          heldAt: now,
          processingStartedAt: now,
          completedAt: now,
          fulfillmentReference: `Internal transfer to ${recipient.email}`,
          userMemo: userMemo?.trim() || null,
        }).returning();
      });
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === "SENDER_WALLET_MISSING") { res.status(400).json({ error: `No ${currencyUpper} wallet found` }); return; }
      if (msg === "INSUFFICIENT_FUNDS") { res.status(400).json({ error: "Insufficient balance" }); return; }
      req.log.error({ err }, "Internal transfer failed");
      res.status(500).json({ error: "Transfer failed" }); return;
    }

    res.status(201).json(mapTransfer(createdTransfer!));
    return;
  }

  const [wallet] = await db
    .select()
    .from(walletsTable)
    .where(and(eq(walletsTable.userId, req.user!.userId), eq(walletsTable.currency, currencyUpper)))
    .limit(1);
  if (!wallet) {
    res.status(400).json({ error: `No ${sourceCurrency.toUpperCase()} wallet found. Deposit first.` }); return;
  }
  if (parseFloat(wallet.balance) < parseFloat(sourceAmount)) {
    res.status(400).json({ error: "Insufficient balance for this amount. Note: admin may add a processing fee — leave headroom." }); return;
  }

  const [request] = await db
    .insert(transferRequestsTable)
    .values({
      id: generateId("tfr"),
      userId: req.user!.userId,
      sourceCurrency: currencyUpper,
      sourceAmount,
      destinationType: destinationType as "INTERNAL_USER" | "CRYPTO_WALLET" | "BANK_WIRE" | "ACH" | "SEPA_INTERNATIONAL" | "ONLINE_PAYMENT",
      destinationDetails,
      status: "NEW",
      userMemo: userMemo?.trim() || null,
    })
    .returning();


  void (async () => {
    try {
      const admins = await db
        .select({ email: usersTable.email })
        .from(usersTable)
        .where(and(inArray(usersTable.role, ["ADMIN", "SUPER_ADMIN"]), eq(usersTable.isActive, true)));
      const [requestingUser] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
      const adminUrl = `${process.env["APP_BASE_URL"] ?? ""}/admin/transfers/${request.id}`;
      for (const admin of admins) {
        await sendEmail(
          "transferRequestAdmin",
          admin.email,
          {
            userName: requestingUser ? `${requestingUser.firstName} ${requestingUser.lastName}`.trim() : req.user!.email,
            userEmail: requestingUser?.email ?? req.user!.email,
            sourceCurrency: request.sourceCurrency,
            sourceAmount: request.sourceAmount,
            destinationType: request.destinationType,
            submittedAt: new Date(),
            adminUrl,
          },
        );
      }
    } catch (err) {
      req.log.error({ err, transferId: request.id }, "Failed to send transfer request admin notification");
    }
  })();

  res.status(201).json(mapTransfer(request));
});

// GET /api/transfers — list user's own transfer requests
router.get("/", requireAuth, async (req, res) => {
  const rows = await db
    .select()
    .from(transferRequestsTable)
    .where(eq(transferRequestsTable.userId, req.user!.userId))
    .orderBy(desc(transferRequestsTable.createdAt));
  res.json(rows.map(mapTransfer));
});

// GET /api/transfers/:id — user gets their own request detail
router.get("/:id", requireAuth, async (req, res) => {
  const id = req.params["id"] as string;
  const [row] = await db
    .select()
    .from(transferRequestsTable)
    .where(and(
      eq(transferRequestsTable.id, id),
      eq(transferRequestsTable.userId, req.user!.userId),
    ))
    .limit(1);
  if (!row) { res.status(404).json({ error: "Request not found" }); return; }
  res.json(mapTransfer(row));
});

// POST /api/transfers/:id/accept-quote — user accepts admin quote, holds funds
router.post("/:id/accept-quote", requireAuth, async (req, res) => {
  const id = req.params["id"] as string;

  const [request] = await db
    .select()
    .from(transferRequestsTable)
    .where(and(
      eq(transferRequestsTable.id, id),
      eq(transferRequestsTable.userId, req.user!.userId),
    ))
    .limit(1);
  if (!request) { res.status(404).json({ error: "Request not found" }); return; }
  if (request.status !== "QUOTED") {
    res.status(409).json({ error: `Cannot accept quote in status ${request.status}` }); return;
  }
  if (!request.quotedTotal) { res.status(400).json({ error: "No quote to accept" }); return; }

  try {
    await db.transaction(async (txn) => {
      const [wallet] = await txn
        .select()
        .from(walletsTable)
        .where(and(eq(walletsTable.userId, req.user!.userId), eq(walletsTable.currency, request.sourceCurrency as WalletCurrency)))
        .for("update")
        .limit(1);
      if (!wallet) throw new Error("WALLET_MISSING");

      const balance = parseFloat(wallet.balance);
      const total = parseFloat(request.quotedTotal!);
      if (balance < total) throw new Error("INSUFFICIENT_FUNDS");

      const balanceAfter = (balance - total).toFixed(8);
      await txn.update(walletsTable).set({ balance: balanceAfter }).where(eq(walletsTable.id, wallet.id));

      await txn.update(transferRequestsTable).set({
        status: "PAID_HOLDING",
        heldAmount: request.quotedTotal!,
        heldAt: new Date(),
      }).where(eq(transferRequestsTable.id, id));
    });
  } catch (err) {
    if ((err as Error).message === "WALLET_MISSING") {
      res.status(500).json({ error: `${request.sourceCurrency} wallet not found. Contact support.` }); return;
    }
    if ((err as Error).message === "INSUFFICIENT_FUNDS") {
      res.status(400).json({ error: "Insufficient balance for this total. Please top up and try again." }); return;
    }
    req.log.error({ err, requestId: id }, "Failed to accept transfer quote");
    res.status(500).json({ error: "Failed to accept quote" }); return;
  }

  res.json({ success: true, message: "Quote accepted. Funds held. Our team will process shortly." });
});

// POST /api/transfers/:id/cancel — user cancels before payment
router.post("/:id/cancel", requireAuth, async (req, res) => {
  const id = req.params["id"] as string;

  const [request] = await db
    .select()
    .from(transferRequestsTable)
    .where(and(
      eq(transferRequestsTable.id, id),
      eq(transferRequestsTable.userId, req.user!.userId),
    ))
    .limit(1);
  if (!request) { res.status(404).json({ error: "Request not found" }); return; }
  if (["COMPLETED", "CANCELLED", "REJECTED", "PROCESSING"].includes(request.status)) {
    res.status(409).json({ error: `Cannot cancel a ${request.status.toLowerCase()} request. Contact support.` }); return;
  }
  if (request.status === "PAID_HOLDING") {
    res.status(409).json({ error: "Cannot self-cancel after payment. Please contact support." }); return;
  }

  await db.update(transferRequestsTable).set({
    status: "CANCELLED",
    cancelledAt: new Date(),
  }).where(eq(transferRequestsTable.id, id));

  res.json({ success: true, message: "Request cancelled" });
});

export { mapTransfer };
export default router;
