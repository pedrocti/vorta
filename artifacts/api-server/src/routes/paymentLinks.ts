// Payment links: an admin bills a client (usually for a concierge service).
//
// Public (no login; the code in the link is the key):
//   GET  /api/pay/:code               what to pay, how, and until when
//   POST /api/pay/:code/submit        { reference, note? } the client says they've paid
// Signed-in users:
//   GET  /api/payment-links/mine      payment requests attached to my account
// Admins:
//   GET  /api/admin/payment-links?status=open|all|ACTIVE|SUBMITTED|CONFIRMED|CANCELLED|EXPIRED
//   POST /api/admin/payment-links                 create
//   GET  /api/admin/payment-links/:id
//   PATCH /api/admin/payment-links/:id            edit (open links only), { ...fields, reason }
//   POST /api/admin/payment-links/:id/confirm     { note? } payment checked and received
//   POST /api/admin/payment-links/:id/reopen      { reason } the reference didn't check out
//   POST /api/admin/payment-links/:id/cancel      { reason }
// Nothing here moves balances: confirming only records that the client paid.
import { Router, type Request } from "express";
import { randomBytes, randomInt } from "node:crypto";
import QRCode from "qrcode";
import { db, paymentLinksTable, usersTable, conciergeRequestsTable, auditLogsTable, type PaymentLink } from "@workspace/db";
import { and, desc, eq, gt, inArray, lte, sql } from "drizzle-orm";
import { sendEmail } from "@workspace/email";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { HttpError, type Tx } from "../lib/money";
import { generateId } from "../lib/id";

export const CURRENCIES = ["USD", "USDT", "USDC", "BTC", "ETH", "EUR", "GBP"] as const;
const MIN_MINUTES = 5;
const MAX_MINUTES = 12 * 7 * 24 * 60; // 12 weeks

const text = (raw: unknown, field: string, max: number, min = 1): string => {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value.length < min) throw new HttpError(400, `${field} is required`);
  if (value.length > max) throw new HttpError(400, `${field} is too long (${max} characters at most)`);
  return value;
};
const optText = (raw: unknown, field: string, max: number): string | null => {
  const value = typeof raw === "string" ? raw.trim() : "";
  return value ? text(value, field, max) : null;
};

export function effectiveStatus(l: Pick<PaymentLink, "status" | "expiresAt">, now = new Date()) {
  return l.status === "ACTIVE" && l.expiresAt <= now ? "EXPIRED" : l.status;
}

function baseUrl(req: Request) {
  return (process.env["APP_BASE_URL"] || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
}
const payUrl = (req: Request, code: string) => `${baseUrl(req)}/pay/${code}`;
const amountText = (v: string) => (v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v);

async function qrFor(l: PaymentLink) {
  if (l.method !== "CRYPTO" || !l.cryptoAddress) return null;
  return QRCode.toDataURL(l.cryptoAddress, { margin: 1, width: 260, errorCorrectionLevel: "M" });
}

// What a client sees: no internal ids, admin notes or email.
async function mapPublic(req: Request, l: PaymentLink) {
  return {
    reference: l.reference,
    code: l.code,
    payUrl: payUrl(req, l.code),
    clientName: l.clientName,
    title: l.title,
    description: l.description,
    amount: amountText(l.amount),
    currency: l.currency,
    method: l.method,
    crypto: l.method === "CRYPTO" ? { asset: l.cryptoAsset, network: l.cryptoNetwork, address: l.cryptoAddress, qr: await qrFor(l) } : null,
    merchant: l.method === "MERCHANT" ? { name: l.merchantName, details: l.paymentDetails } : null,
    expiresAt: l.expiresAt.toISOString(),
    status: effectiveStatus(l),
    payerReference: l.payerReference,
    submittedAt: l.submittedAt?.toISOString() ?? null,
    confirmedAt: l.confirmedAt?.toISOString() ?? null,
    createdAt: l.createdAt.toISOString(),
  };
}

function mapAdmin(req: Request, l: PaymentLink) {
  return {
    id: l.id,
    reference: l.reference,
    code: l.code,
    payUrl: payUrl(req, l.code),
    userId: l.userId,
    conciergeRequestId: l.conciergeRequestId,
    clientName: l.clientName,
    clientEmail: l.clientEmail,
    title: l.title,
    description: l.description,
    amount: amountText(l.amount),
    currency: l.currency,
    method: l.method,
    cryptoAsset: l.cryptoAsset,
    cryptoNetwork: l.cryptoNetwork,
    cryptoAddress: l.cryptoAddress,
    merchantName: l.merchantName,
    paymentDetails: l.paymentDetails,
    expiresAt: l.expiresAt.toISOString(),
    status: effectiveStatus(l),
    payerReference: l.payerReference,
    payerNote: l.payerNote,
    submittedAt: l.submittedAt?.toISOString() ?? null,
    confirmedAt: l.confirmedAt?.toISOString() ?? null,
    cancelledAt: l.cancelledAt?.toISOString() ?? null,
    cancelReason: l.cancelReason,
    editCount: l.editCount,
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  };
}

// ── Reading the admin's form ────────────────────────────────────────────────
type Fields = Partial<Pick<PaymentLink,
  "clientName" | "clientEmail" | "title" | "description" | "amount" | "currency" | "method" |
  "cryptoAsset" | "cryptoNetwork" | "cryptoAddress" | "merchantName" | "paymentDetails" | "expiresAt">>;

function readFields(b: Record<string, unknown>, creating: boolean): Fields {
  const f: Fields = {};
  const has = (k: string) => creating || b[k] !== undefined;
  if (has("title")) f.title = text(b["title"], "What the payment is for", 140);
  if (has("description")) f.description = optText(b["description"], "Description", 2000);
  if (b["clientName"] !== undefined) f.clientName = optText(b["clientName"], "Client name", 120) ?? undefined;
  if (b["clientEmail"] !== undefined) {
    const email = optText(b["clientEmail"], "Client email", 200);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new HttpError(400, "Client email doesn't look right");
    f.clientEmail = email ? email.toLowerCase() : null;
  }
  if (has("amount")) {
    const raw = String(b["amount"] ?? "").trim();
    if (!/^\d{1,10}(\.\d{1,8})?$/.test(raw) || Number(raw) <= 0) throw new HttpError(400, "Amount must be a positive number with at most 8 decimals");
    f.amount = raw;
  }
  if (has("currency")) {
    const c = String(b["currency"] ?? "").trim().toUpperCase();
    if (!(CURRENCIES as readonly string[]).includes(c)) throw new HttpError(400, `Currency must be one of ${CURRENCIES.join(", ")}`);
    f.currency = c;
  }
  if (has("method")) {
    const m = String(b["method"] ?? "").toUpperCase();
    if (m !== "CRYPTO" && m !== "MERCHANT") throw new HttpError(400, "Payment method must be CRYPTO or MERCHANT");
    f.method = m;
  }
  if (b["cryptoAsset"] !== undefined) f.cryptoAsset = optText(b["cryptoAsset"], "Coin", 20)?.toUpperCase() ?? null;
  if (b["cryptoNetwork"] !== undefined) f.cryptoNetwork = optText(b["cryptoNetwork"], "Network", 40);
  if (b["cryptoAddress"] !== undefined) {
    const a = optText(b["cryptoAddress"], "Wallet address", 120);
    if (a && (/\s/.test(a) || a.length < 20)) throw new HttpError(400, "Wallet address doesn't look right (no spaces, at least 20 characters)");
    f.cryptoAddress = a;
  }
  if (b["merchantName"] !== undefined) f.merchantName = optText(b["merchantName"], "Merchant name", 120);
  if (b["paymentDetails"] !== undefined) f.paymentDetails = optText(b["paymentDetails"], "Payment details", 2000);
  if (has("expiresInMinutes")) {
    const minutes = Number(b["expiresInMinutes"]);
    if (!Number.isInteger(minutes) || minutes < MIN_MINUTES || minutes > MAX_MINUTES) {
      throw new HttpError(400, "The link must stay open between 5 minutes and 12 weeks");
    }
    f.expiresAt = new Date(Date.now() + minutes * 60_000);
  }
  return f;
}

// The method decides which details are needed; details for the other method are cleared.
function settleMethod(merged: Fields) {
  if (merged.method === "CRYPTO") {
    if (!merged.cryptoAsset) throw new HttpError(400, "Coin is required for a crypto payment (e.g. USDT)");
    if (!merged.cryptoAddress) throw new HttpError(400, "Wallet address is required for a crypto payment");
    merged.merchantName = null;
  } else if (merged.method === "MERCHANT") {
    if (!merged.paymentDetails) throw new HttpError(400, "Payment details are required for merchant pay");
    merged.cryptoAsset = null;
    merged.cryptoNetwork = null;
    merged.cryptoAddress = null;
  }
}

async function audit(tx: Tx, req: Request, action: string, id: string, before: unknown, after: unknown) {
  await tx.insert(auditLogsTable).values({
    id: generateId("aud"), adminId: req.user!.userId, action, targetType: "payment_link", targetId: id,
    ipAddress: req.ip ?? "", userAgent: req.headers["user-agent"] ?? null,
    beforeState: before as Record<string, unknown> | null, afterState: after as Record<string, unknown> | null,
  });
}

async function newReference(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const ref = `PL-${randomInt(100000, 1000000)}`;
    const [hit] = await db.select({ id: paymentLinksTable.id }).from(paymentLinksTable).where(eq(paymentLinksTable.reference, ref)).limit(1);
    if (!hit) return ref;
  }
  throw new HttpError(500, "Couldn't make a reference; please try again");
}

const pick = (l: PaymentLink) => ({
  title: l.title, amount: amountText(l.amount), currency: l.currency, method: l.method, cryptoAsset: l.cryptoAsset,
  cryptoNetwork: l.cryptoNetwork, cryptoAddress: l.cryptoAddress, merchantName: l.merchantName,
  paymentDetails: l.paymentDetails, expiresAt: l.expiresAt.toISOString(), status: l.status,
  clientName: l.clientName, clientEmail: l.clientEmail, description: l.description,
});

// ── Public ──────────────────────────────────────────────────────────────────
export const publicPayRouter = Router();

async function byCode(code: string) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(code)) throw new HttpError(404, "Payment link not found");
  const [l] = await db.select().from(paymentLinksTable).where(eq(paymentLinksTable.code, code)).limit(1);
  if (!l) throw new HttpError(404, "Payment link not found");
  return l;
}

publicPayRouter.get("/:code", async (req, res) => {
  const l = await byCode(req.params.code);
  res.set("Cache-Control", "no-store");
  res.json(await mapPublic(req, l));
});

publicPayRouter.post("/:code/submit", async (req, res) => {
  const l = await byCode(req.params.code);
  const reference = text(req.body?.reference, "Your payment reference", 200, 3);
  const note = optText(req.body?.note, "Note", 1000);
  const status = effectiveStatus(l);
  if (status === "EXPIRED") throw new HttpError(409, "This payment link has expired. Contact support for a new one.");
  if (status !== "ACTIVE") throw new HttpError(409, status === "SUBMITTED" ? "We've already received your payment details" : "This payment link is no longer open");
  const [updated] = await db.update(paymentLinksTable)
    .set({ status: "SUBMITTED", payerReference: reference, payerNote: note, submittedAt: new Date() })
    .where(and(eq(paymentLinksTable.id, l.id), eq(paymentLinksTable.status, "ACTIVE"), gt(paymentLinksTable.expiresAt, new Date())))
    .returning();
  if (!updated) throw new HttpError(409, "This payment link is no longer open");

  void (async () => {
    try {
      const admins = await db.select({ email: usersTable.email }).from(usersTable)
        .where(and(inArray(usersTable.role, ["ADMIN", "SUPER_ADMIN"]), eq(usersTable.isActive, true)));
      for (const a of admins) {
        await sendEmail("paymentLinkSubmittedAdmin", a.email, {
          reference: updated.reference, title: updated.title, clientName: updated.clientName,
          amount: amountText(updated.amount), currency: updated.currency, payerReference: reference, payerNote: note,
          adminUrl: `${baseUrl(req)}/admin/payment-links/${updated.id}`,
        });
      }
    } catch (err) {
      req.log.warn({ err }, "Payment submitted email not sent");
    }
  })();
  res.json(await mapPublic(req, updated));
});

// ── Signed-in users ─────────────────────────────────────────────────────────
export const userPaymentLinksRouter = Router();
userPaymentLinksRouter.use(requireAuth);

userPaymentLinksRouter.get("/mine", async (req, res) => {
  const rows = await db.select().from(paymentLinksTable)
    .where(and(eq(paymentLinksTable.userId, req.user!.userId), inArray(paymentLinksTable.status, ["ACTIVE", "SUBMITTED", "CONFIRMED"])))
    .orderBy(desc(paymentLinksTable.createdAt)).limit(50);
  res.json({ links: await Promise.all(rows.map((l) => mapPublic(req, l))) });
});

// ── Admins ──────────────────────────────────────────────────────────────────
export const adminPaymentLinksRouter = Router();
adminPaymentLinksRouter.use(requireAuth, requireAdmin);

async function load(id: string) {
  const [l] = await db.select().from(paymentLinksTable).where(eq(paymentLinksTable.id, id)).limit(1);
  if (!l) throw new HttpError(404, "Payment link not found");
  return l;
}

adminPaymentLinksRouter.get("/", async (req, res) => {
  const filter = String(req.query["status"] ?? "open").toUpperCase();
  const now = new Date();
  const where =
    filter === "ALL" ? undefined
    : filter === "OPEN" ? sql`(${paymentLinksTable.status} = 'SUBMITTED' or (${paymentLinksTable.status} = 'ACTIVE' and ${paymentLinksTable.expiresAt} > ${now}))`
    : filter === "EXPIRED" ? and(eq(paymentLinksTable.status, "ACTIVE"), lte(paymentLinksTable.expiresAt, now))
    : filter === "ACTIVE" ? and(eq(paymentLinksTable.status, "ACTIVE"), gt(paymentLinksTable.expiresAt, now))
    : eq(paymentLinksTable.status, filter);
  const rows = await db.select().from(paymentLinksTable).where(where).orderBy(desc(paymentLinksTable.createdAt)).limit(300);
  const { rows: counts } = await db.execute(sql`
    select case when status = 'ACTIVE' and expires_at <= now() then 'EXPIRED' else status end as s, count(*)::int as n
    from payment_links group by 1`);
  res.json({
    links: rows.map((l) => mapAdmin(req, l)),
    counts: Object.fromEntries((counts as { s: string; n: number }[]).map((c) => [c.s, c.n])),
  });
});

adminPaymentLinksRouter.post("/", async (req, res) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const f = readFields(b, true);
  settleMethod(f);

  // Optionally attached to a client's account and/or a concierge request.
  let userId = optText(b["userId"], "Client account", 80);
  const conciergeRequestId = optText(b["conciergeRequestId"], "Concierge request", 80);
  if (conciergeRequestId) {
    const [cr] = await db.select({ userId: conciergeRequestsTable.userId }).from(conciergeRequestsTable)
      .where(eq(conciergeRequestsTable.id, conciergeRequestId)).limit(1);
    if (!cr) throw new HttpError(400, "That concierge request doesn't exist");
    if (userId && userId !== cr.userId) throw new HttpError(400, "That concierge request belongs to a different client");
    userId = cr.userId;
  }
  let user: { email: string; firstName: string; lastName: string } | undefined;
  if (userId) {
    [user] = await db.select({ email: usersTable.email, firstName: usersTable.firstName, lastName: usersTable.lastName })
      .from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    if (!user) throw new HttpError(400, "That client account doesn't exist");
  }
  const clientName = f.clientName ?? (user ? `${user.firstName} ${user.lastName}`.trim() : null);
  if (!clientName) throw new HttpError(400, "Client name is required");
  const clientEmail = f.clientEmail !== undefined ? f.clientEmail : (user?.email ?? null);

  const id = generateId("plk");
  const reference = await newReference();
  const code = randomBytes(16).toString("base64url");
  const created = await db.transaction(async (tx) => {
    const [row] = await tx.insert(paymentLinksTable).values({
      id, code, reference, createdBy: req.user!.userId, userId, conciergeRequestId,
      clientName, clientEmail,
      title: f.title!, description: f.description ?? null, amount: f.amount!, currency: f.currency!, method: f.method!,
      cryptoAsset: f.cryptoAsset ?? null, cryptoNetwork: f.cryptoNetwork ?? null, cryptoAddress: f.cryptoAddress ?? null,
      merchantName: f.merchantName ?? null, paymentDetails: f.paymentDetails ?? null, expiresAt: f.expiresAt!,
    }).returning();
    await audit(tx, req, "PAYMENT_LINK_CREATE", id, null, pick(row!));
    return row!;
  });

  if (created.clientEmail && b["sendEmail"] !== false) {
    void sendEmail("paymentLinkClient", created.clientEmail, {
      clientName: created.clientName, reference: created.reference, title: created.title,
      amount: amountText(created.amount), currency: created.currency,
      expiresAt: created.expiresAt.toUTCString().replace(" GMT", " UTC"), payUrl: payUrl(req, created.code),
    }).catch((err: unknown) => req.log.warn({ err }, "Payment link email not sent"));
  }
  res.status(201).json(mapAdmin(req, created));
});

adminPaymentLinksRouter.get("/:id", async (req, res) => {
  const l = await load(req.params.id);
  const history = await db.select().from(auditLogsTable)
    .where(and(eq(auditLogsTable.targetType, "payment_link"), eq(auditLogsTable.targetId, l.id)))
    .orderBy(desc(auditLogsTable.createdAt)).limit(50);
  res.json({
    ...mapAdmin(req, l),
    history: history.map((h) => ({ action: h.action, at: h.createdAt.toISOString(), before: h.beforeState, after: h.afterState })),
  });
});

adminPaymentLinksRouter.patch("/:id", async (req, res) => {
  const l = await load(req.params.id);
  if (l.status !== "ACTIVE") throw new HttpError(409, "Only open links can be edited; this one is " + effectiveStatus(l).toLowerCase());
  const b = (req.body ?? {}) as Record<string, unknown>;
  const reason = text(b["reason"], "Reason for the change", 300, 3);
  const f = readFields(b, false);
  const merged: Fields = { ...pick(l), ...f, expiresAt: f.expiresAt ?? l.expiresAt } as Fields;
  // Switching merchant → crypto drops the old merchant instructions unless new details came with it.
  if (f.method === "CRYPTO" && l.method !== "CRYPTO" && b["paymentDetails"] === undefined) merged.paymentDetails = null;
  settleMethod(merged);
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx.update(paymentLinksTable).set({
      clientName: merged.clientName!, clientEmail: merged.clientEmail ?? null, title: merged.title!, description: merged.description ?? null,
      amount: merged.amount!, currency: merged.currency!, method: merged.method!,
      cryptoAsset: merged.cryptoAsset ?? null, cryptoNetwork: merged.cryptoNetwork ?? null, cryptoAddress: merged.cryptoAddress ?? null,
      merchantName: merged.merchantName ?? null, paymentDetails: merged.paymentDetails ?? null, expiresAt: merged.expiresAt!,
      editCount: sql`${paymentLinksTable.editCount} + 1`,
    }).where(and(eq(paymentLinksTable.id, l.id), eq(paymentLinksTable.status, "ACTIVE"))).returning();
    if (!row) throw new HttpError(409, "This link changed while you were editing it; reload and try again");
    await audit(tx, req, "PAYMENT_LINK_EDIT", l.id, pick(l), { ...pick(row), reason });
    return row;
  });
  res.json(mapAdmin(req, updated));
});

async function transition(req: Request, from: string[], action: string, set: Partial<PaymentLink>, extra: Record<string, unknown>) {
  const l = await load(req.params["id"] as string);
  if (!from.includes(l.status)) throw new HttpError(409, `Can't do that to a link that is ${effectiveStatus(l).toLowerCase()}`);
  return db.transaction(async (tx) => {
    const [row] = await tx.update(paymentLinksTable).set(set)
      .where(and(eq(paymentLinksTable.id, l.id), eq(paymentLinksTable.status, l.status))).returning();
    if (!row) throw new HttpError(409, "This link changed in the meantime; reload and try again");
    await audit(tx, req, action, l.id, { status: l.status }, { status: row.status, ...extra });
    return row;
  });
}

adminPaymentLinksRouter.post("/:id/confirm", async (req, res) => {
  const note = optText(req.body?.note, "Note", 500);
  const row = await transition(req, ["SUBMITTED", "ACTIVE"], "PAYMENT_LINK_CONFIRM",
    { status: "CONFIRMED", confirmedAt: new Date(), confirmedBy: req.user!.userId }, { note });
  res.json(mapAdmin(req, row));
});

adminPaymentLinksRouter.post("/:id/reopen", async (req, res) => {
  const reason = text(req.body?.reason, "Reason", 300, 3);
  const row = await transition(req, ["SUBMITTED"], "PAYMENT_LINK_REOPEN",
    { status: "ACTIVE", payerReference: null, payerNote: null, submittedAt: null }, { reason });
  res.json(mapAdmin(req, row));
});

adminPaymentLinksRouter.post("/:id/cancel", async (req, res) => {
  const reason = text(req.body?.reason, "Reason", 300, 3);
  const row = await transition(req, ["ACTIVE", "SUBMITTED"], "PAYMENT_LINK_CANCEL",
    { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason }, { reason });
  res.json(mapAdmin(req, row));
});
