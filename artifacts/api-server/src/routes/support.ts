// Support tickets for users.
//   GET  /api/support/tickets              my tickets, newest activity first
//   POST /api/support/tickets              open a ticket { category, subject, message }
//   GET  /api/support/tickets/:id          one ticket with its messages
//   POST /api/support/tickets/:id/messages reply { body } (a resolved ticket reopens)
//   POST /api/support/tickets/:id/close    close my ticket
import { Router } from "express";
import { randomInt } from "node:crypto";
import { db, supportTicketsTable, supportMessagesTable, usersTable, type SupportTicket } from "@workspace/db";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { HttpError } from "../lib/money";
import { generateId } from "../lib/id";
import { sendEmail } from "@workspace/email";
import { appBaseUrl } from "../lib/appUrl";

const router = Router();
router.use(requireAuth);

export const CATEGORIES = ["ACCOUNT", "DEPOSIT", "WITHDRAWAL", "TRANSFER", "SAVINGS", "CARD", "KYC", "OTHER"] as const;
export const CATEGORY_LABEL: Record<string, string> = {
  ACCOUNT: "Account & login", DEPOSIT: "Deposits", WITHDRAWAL: "Withdrawals", TRANSFER: "Transfers",
  SAVINGS: "HiveSave", CARD: "Card", KYC: "Verification (KYC)", OTHER: "Something else",
};
const OPEN_STATES = ["OPEN", "PENDING_USER"];

export function text(raw: unknown, field: string, max: number, min = 1): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value.length < min) throw new HttpError(400, `${field} is required`);
  if (value.length > max) throw new HttpError(400, `${field} is too long (${max} characters at most)`);
  return value;
}

export function mapTicket(t: SupportTicket) {
  return {
    id: t.id, reference: t.reference, category: t.category, categoryLabel: CATEGORY_LABEL[t.category] ?? t.category,
    subject: t.subject, status: t.status, lastMessageAt: t.lastMessageAt.toISOString(),
    closedAt: t.closedAt?.toISOString() ?? null, createdAt: t.createdAt.toISOString(),
  };
}

export async function messagesOf(ticketId: string) {
  const rows = await db.select({
    id: supportMessagesTable.id, authorRole: supportMessagesTable.authorRole, body: supportMessagesTable.body,
    createdAt: supportMessagesTable.createdAt, firstName: usersTable.firstName,
  }).from(supportMessagesTable)
    .leftJoin(usersTable, eq(usersTable.id, supportMessagesTable.authorId))
    .where(eq(supportMessagesTable.ticketId, ticketId))
    .orderBy(asc(supportMessagesTable.createdAt));
  return rows.map((m) => ({
    id: m.id, authorRole: m.authorRole, body: m.body, createdAt: m.createdAt.toISOString(),
    // Users see "VortaHive Support", never an individual admin's name.
    authorName: m.authorRole === "ADMIN" ? "VortaHive Support" : m.authorRole === "SYSTEM" ? "VortaHive" : (m.firstName ?? "You"),
  }));
}

async function notifyAdmins(event: "NEW" | "REPLY", ticket: SupportTicket, message: string, log: Parameters<typeof sendEmail>[3]) {
  try {
    const admins = await db.select({ email: usersTable.email }).from(usersTable)
      .where(and(inArray(usersTable.role, ["ADMIN", "SUPER_ADMIN"]), eq(usersTable.isActive, true)));
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, ticket.userId)).limit(1);
    const adminUrl = `${appBaseUrl()}/admin/support/${ticket.id}`;
    for (const admin of admins) {
      await sendEmail("supportTicketAdmin", admin.email, {
        event, reference: ticket.reference, userName: user ? `${user.firstName} ${user.lastName}`.trim() : "",
        userEmail: user?.email ?? "", category: CATEGORY_LABEL[ticket.category] ?? ticket.category,
        subject: ticket.subject, message, adminUrl,
      }, log);
    }
  } catch (err) {
    log?.error({ err, ticketId: ticket.id }, "Failed to notify admins about a support ticket");
  }
}

async function own(userId: string, id: string) {
  const [t] = await db.select().from(supportTicketsTable)
    .where(and(eq(supportTicketsTable.id, id), eq(supportTicketsTable.userId, userId))).limit(1);
  if (!t) throw new HttpError(404, "Ticket not found");
  return t;
}

router.get("/tickets", async (req, res) => {
  const rows = await db.select().from(supportTicketsTable)
    .where(eq(supportTicketsTable.userId, req.user!.userId))
    .orderBy(desc(supportTicketsTable.lastMessageAt)).limit(100);
  res.json(rows.map(mapTicket));
});

router.post("/tickets", async (req, res) => {
  const body = req.body ?? {};
  const category = body.category;
  if (!CATEGORIES.includes(category)) throw new HttpError(400, "Choose what the ticket is about");
  const subject = text(body.subject, "Subject", 120, 3);
  const message = text(body.message, "Message", 5000, 10);
  const userId = req.user!.userId;

  const { rows } = await db.execute(sql`
    select count(*)::int as n from support_tickets where user_id = ${userId} and status in ('OPEN','PENDING_USER')`);
  if ((rows[0] as { n: number }).n >= 10) throw new HttpError(409, "You have 10 open tickets. Please wait for a reply or close one first.");

  const ticket = await db.transaction(async (tx) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const reference = `VH-${randomInt(100000, 1000000)}`;
      const [taken] = await tx.select({ id: supportTicketsTable.id }).from(supportTicketsTable).where(eq(supportTicketsTable.reference, reference)).limit(1);
      if (taken) continue;
      const id = generateId("tkt");
      const [t] = await tx.insert(supportTicketsTable).values({ id, reference, userId, category, subject }).returning();
      await tx.insert(supportMessagesTable).values({ id: generateId("tmsg"), ticketId: id, authorRole: "USER", authorId: userId, body: message });
      return t!;
    }
    throw new HttpError(500, "Could not create a ticket reference, please try again");
  });
  void notifyAdmins("NEW", ticket, message, req.log);
  res.status(201).json({ ...mapTicket(ticket), messages: await messagesOf(ticket.id) });
});

router.get("/tickets/:id", async (req, res) => {
  const t = await own(req.user!.userId, req.params.id);
  res.json({ ...mapTicket(t), messages: await messagesOf(t.id) });
});

router.post("/tickets/:id/messages", async (req, res) => {
  const t = await own(req.user!.userId, req.params.id);
  if (t.status === "CLOSED") throw new HttpError(409, "This ticket is closed. Open a new one if you still need help.");
  const message = text(req.body?.body, "Message", 5000);
  const updated = await db.transaction(async (tx) => {
    await tx.insert(supportMessagesTable).values({ id: generateId("tmsg"), ticketId: t.id, authorRole: "USER", authorId: req.user!.userId, body: message });
    const [u] = await tx.update(supportTicketsTable)
      .set({ status: "OPEN", lastMessageAt: new Date() })
      .where(eq(supportTicketsTable.id, t.id)).returning();
    return u!;
  });
  void notifyAdmins("REPLY", updated, message, req.log);
  res.json({ ...mapTicket(updated), messages: await messagesOf(t.id) });
});

router.post("/tickets/:id/close", async (req, res) => {
  const t = await own(req.user!.userId, req.params.id);
  if (t.status === "CLOSED") {
    res.json({ ...mapTicket(t), messages: await messagesOf(t.id) });
    return;
  }
  const updated = await db.transaction(async (tx) => {
    await tx.insert(supportMessagesTable).values({ id: generateId("tmsg"), ticketId: t.id, authorRole: "SYSTEM", body: "Closed by the customer." });
    const [u] = await tx.update(supportTicketsTable).set({ status: "CLOSED", closedAt: new Date(), lastMessageAt: new Date() })
      .where(eq(supportTicketsTable.id, t.id)).returning();
    return u!;
  });
  res.json({ ...mapTicket(updated), messages: await messagesOf(t.id) });
});

export { OPEN_STATES };
export default router;
