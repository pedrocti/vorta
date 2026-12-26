import { Router } from "express";
import { db } from "@workspace/db";
import {
  conciergeRequestsTable,
  conciergeMessagesTable,
  usersTable,
  walletsTable,
} from "@workspace/db";
import { eq, and, desc, inArray } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { HttpError, debitWallet, writeLedger } from "../lib/money";
import { usdAccountingOn, getUsdWallet, formatUsd } from "../lib/usd";
import { generateId } from "../lib/id";
import { sendEmail } from "@workspace/email";
import { appBaseUrl } from "../lib/appUrl";

// Concierge amounts are USD once USD accounting is on, USDT until then.
export function formatConcierge(amount: string) {
  return usdAccountingOn() ? formatUsd(amount) : `${amount} USDT`;
}

// How a paid concierge request appears in the user's transaction history.
const LEDGER_TYPE_BY_CATEGORY = {
  GIFT: "GIFT_SENT",
  FLIGHT: "FLIGHT_PURCHASE",
  EVENT: "TICKET_PURCHASE",
  BILL_PAYMENT: "BILL_PAYMENT",
} as const;

const router = Router();

const VALID_CATEGORIES = new Set(["GIFT", "FLIGHT", "EVENT", "BILL_PAYMENT"]);

function mapRequest(r: typeof conciergeRequestsTable.$inferSelect) {
  return {
    id: r.id,
    userId: r.userId,
    category: r.category,
    status: r.status,
    title: r.title,
    details: r.details,
    estimatedBudget: r.estimatedBudget,
    quotedAmount: r.quotedAmount,
    quotedAt: r.quotedAt?.toISOString() ?? null,
    quoteNotes: r.quoteNotes,
    heldAmount: r.heldAmount,
    heldAt: r.heldAt?.toISOString() ?? null,
    assignedAdminId: r.assignedAdminId,
    completedAt: r.completedAt?.toISOString() ?? null,
    cancelledAt: r.cancelledAt?.toISOString() ?? null,
    cancellationReason: r.cancellationReason,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function mapMessage(m: typeof conciergeMessagesTable.$inferSelect) {
  return {
    id: m.id,
    requestId: m.requestId,
    authorId: m.authorId,
    authorRole: m.authorRole,
    body: m.body,
    attachments: m.attachments,
    createdAt: m.createdAt.toISOString(),
  };
}

// POST /api/concierge/requests — submit a new concierge request
router.post("/requests", requireAuth, async (req, res) => {
  const { category, title, details, estimatedBudget } = req.body as {
    category?: string;
    title?: string;
    details?: unknown;
    estimatedBudget?: string;
  };

  if (!category || !VALID_CATEGORIES.has(category)) {
    res.status(400).json({ error: "Valid category is required (GIFT, FLIGHT, EVENT, BILL_PAYMENT)" });
    return;
  }
  if (!title || typeof title !== "string" || title.trim().length === 0) {
    res.status(400).json({ error: "Title is required" });
    return;
  }
  if (!details || typeof details !== "object") {
    res.status(400).json({ error: "Details object is required" });
    return;
  }

  const [request] = await db
    .insert(conciergeRequestsTable)
    .values({
      id: generateId("cnc"),
      userId: req.user!.userId,
      category: category as "GIFT" | "FLIGHT" | "EVENT" | "BILL_PAYMENT",
      status: "NEW",
      title: title.trim(),
      details,
      estimatedBudget: estimatedBudget && /^[0-9]+(\.[0-9]+)?$/.test(estimatedBudget) ? estimatedBudget : null,
    })
    .returning();

  // System welcome message
  await db.insert(conciergeMessagesTable).values({
    id: generateId("cncm"),
    requestId: request.id,
    authorId: null,
    authorRole: "SYSTEM",
    body: "Request received. A member of our team will review your request and follow up shortly.",
    attachments: null,
  });

  void (async () => {
    try {
      const admins = await db
        .select({ email: usersTable.email })
        .from(usersTable)
        .where(and(inArray(usersTable.role, ["ADMIN", "SUPER_ADMIN"]), eq(usersTable.isActive, true)));
      const [requestingUser] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.userId)).limit(1);
      const adminUrl = `${appBaseUrl()}/admin/concierge/${request.id}`;
      for (const admin of admins) {
        await sendEmail(
          "conciergeRequestAdmin",
          admin.email,
          {
            userName: requestingUser ? `${requestingUser.firstName} ${requestingUser.lastName}`.trim() : req.user!.email,
            userEmail: requestingUser?.email ?? req.user!.email,
            category: request.category,
            summary: request.title,
            submittedAt: new Date(),
            adminUrl,
          },
        );
      }
    } catch (err) {
      req.log.error({ err, requestId: request.id }, "Failed to send concierge request admin notification");
    }
  })();

  res.status(201).json(mapRequest(request));
});

// GET /api/concierge/requests — list user's own requests
router.get("/requests", requireAuth, async (req, res) => {
  const rows = await db
    .select()
    .from(conciergeRequestsTable)
    .where(eq(conciergeRequestsTable.userId, req.user!.userId))
    .orderBy(desc(conciergeRequestsTable.createdAt));
  res.json(rows.map(mapRequest));
});

// GET /api/concierge/requests/:id — get one request (owner only)
router.get("/requests/:id", requireAuth, async (req, res) => {
  const id = req.params["id"] as string;
  const [request] = await db
    .select()
    .from(conciergeRequestsTable)
    .where(and(
      eq(conciergeRequestsTable.id, id),
      eq(conciergeRequestsTable.userId, req.user!.userId),
    ))
    .limit(1);
  if (!request) {
    res.status(404).json({ error: "Request not found" });
    return;
  }

  const messages = await db
    .select()
    .from(conciergeMessagesTable)
    .where(eq(conciergeMessagesTable.requestId, id))
    .orderBy(conciergeMessagesTable.createdAt);

  res.json({
    request: mapRequest(request),
    messages: messages.map(mapMessage),
  });
});

// POST /api/concierge/requests/:id/messages — user posts a message on their own request
router.post("/requests/:id/messages", requireAuth, async (req, res) => {
  const id = req.params["id"] as string;
  const { body, attachments } = req.body as { body?: string; attachments?: unknown };

  if (!body || typeof body !== "string" || body.trim().length === 0) {
    res.status(400).json({ error: "Message body is required" });
    return;
  }

  const [request] = await db
    .select()
    .from(conciergeRequestsTable)
    .where(and(
      eq(conciergeRequestsTable.id, id),
      eq(conciergeRequestsTable.userId, req.user!.userId),
    ))
    .limit(1);
  if (!request) {
    res.status(404).json({ error: "Request not found" });
    return;
  }
  if (request.status === "COMPLETED" || request.status === "CANCELLED") {
    res.status(409).json({ error: "Cannot post messages on a closed request" });
    return;
  }

  const [message] = await db.insert(conciergeMessagesTable).values({
    id: generateId("cncm"),
    requestId: id,
    authorId: req.user!.userId,
    authorRole: "USER",
    body: body.trim(),
    attachments: Array.isArray(attachments) ? attachments : null,
  }).returning();

  res.status(201).json(mapMessage(message));
});

// POST /api/concierge/requests/:id/accept-quote — user accepts admin quote, holds funds
router.post("/requests/:id/accept-quote", requireAuth, async (req, res) => {
  const id = req.params["id"] as string;

  await db.transaction(async (txn) => {
    const [request] = await txn
      .select()
      .from(conciergeRequestsTable)
      .where(and(
        eq(conciergeRequestsTable.id, id),
        eq(conciergeRequestsTable.userId, req.user!.userId),
      ))
      .for("update");
    if (!request) throw new HttpError(404, "Request not found");
    if (request.status !== "QUOTED") throw new HttpError(409, `Cannot accept quote in status ${request.status}`);
    if (!request.quotedAmount) throw new HttpError(400, "No quote to accept");

    const usd = usdAccountingOn();
    const [wallet] = usd
      ? [await getUsdWallet(txn, req.user!.userId)]
      : await txn
          .select()
          .from(walletsTable)
          .where(and(eq(walletsTable.userId, req.user!.userId), eq(walletsTable.currency, "USDT")));
    if (!wallet) throw new HttpError(500, "USDT wallet not found. Contact support.");
    const held = await debitWallet(txn, wallet.id, request.quotedAmount);
    if (!held) {
      throw new HttpError(400, `Insufficient ${usd ? "" : "USDT "}balance for this quote. Please deposit and try again.`);
    }
    await writeLedger(txn, {
      userId: req.user!.userId,
      walletId: wallet.id,
      type: LEDGER_TYPE_BY_CATEGORY[request.category],
      amount: request.quotedAmount,
      currency: wallet.currency,
      ...held,
      description: `Concierge · ${request.title}`,
      metadata: { conciergeRequestId: id, category: request.category, hold: true },
    });

    await txn.update(conciergeRequestsTable).set({
      status: "PAID_HOLDING",
      heldAmount: request.quotedAmount,
      heldAt: new Date(),
    }).where(eq(conciergeRequestsTable.id, id));

    await txn.insert(conciergeMessagesTable).values({
      id: generateId("cncm"),
      requestId: id,
      authorId: null,
      authorRole: "SYSTEM",
      body: `User accepted quote of ${formatConcierge(request.quotedAmount)}. Funds held.`,
      attachments: null,
    });
  });

  res.json({ success: true, message: "Quote accepted. Funds held. Our team will begin fulfilling your request." });
});

// POST /api/concierge/requests/:id/cancel — user cancels before quote acceptance
router.post("/requests/:id/cancel", requireAuth, async (req, res) => {
  const id = req.params["id"] as string;
  const { reason } = req.body as { reason?: string };

  await db.transaction(async (txn) => {
    const [request] = await txn
      .select()
      .from(conciergeRequestsTable)
      .where(and(
        eq(conciergeRequestsTable.id, id),
        eq(conciergeRequestsTable.userId, req.user!.userId),
      ))
      .for("update");
    if (!request) throw new HttpError(404, "Request not found");
    if (request.status === "COMPLETED" || request.status === "CANCELLED") {
      throw new HttpError(409, `Cannot cancel a ${request.status.toLowerCase()} request`);
    }
    if (request.status === "PAID_HOLDING" || request.status === "FULFILLING") {
      throw new HttpError(409, "Cannot self-cancel after payment. Please contact support.");
    }
    await txn.update(conciergeRequestsTable).set({
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancellationReason: reason?.trim() || "User cancelled",
    }).where(eq(conciergeRequestsTable.id, id));
  });

  await db.insert(conciergeMessagesTable).values({
    id: generateId("cncm"),
    requestId: id,
    authorId: req.user!.userId,
    authorRole: "SYSTEM",
    body: `User cancelled: ${reason?.trim() || "no reason provided"}`,
    attachments: null,
  });

  res.json({ success: true, message: "Request cancelled" });
});

export { mapRequest, mapMessage };
export default router;
