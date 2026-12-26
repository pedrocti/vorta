// Support tickets for admins.
//   GET  /api/admin/support/tickets?status=open|all|OPEN|PENDING_USER|RESOLVED|CLOSED
//   GET  /api/admin/support/tickets/:id
//   POST /api/admin/support/tickets/:id/messages  reply { body, resolve? }
//   POST /api/admin/support/tickets/:id/status    { status }
import { Router } from "express";
import { db, supportTicketsTable, supportMessagesTable, usersTable, auditLogsTable } from "@workspace/db";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { HttpError } from "../lib/money";
import { generateId } from "../lib/id";
import { sendEmail } from "@workspace/email";
import { mapTicket, messagesOf, text, OPEN_STATES } from "./support";
import { appBaseUrl } from "../lib/appUrl";

const router = Router();
router.use(requireAuth, requireAdmin);

const STATUSES = ["OPEN", "PENDING_USER", "RESOLVED", "CLOSED"];

async function load(id: string) {
  const [row] = await db.select({ t: supportTicketsTable, email: usersTable.email, firstName: usersTable.firstName, lastName: usersTable.lastName })
    .from(supportTicketsTable).innerJoin(usersTable, eq(usersTable.id, supportTicketsTable.userId))
    .where(eq(supportTicketsTable.id, id)).limit(1);
  if (!row) throw new HttpError(404, "Ticket not found");
  return row;
}

async function detail(id: string) {
  const row = await load(id);
  return { ...mapTicket(row.t), user: { id: row.t.userId, email: row.email, name: `${row.firstName} ${row.lastName}`.trim() }, messages: await messagesOf(id) };
}

router.get("/tickets", async (req, res) => {
  const filter = (req.query["status"] as string | undefined) ?? "open";
  const statuses = filter === "all" ? null : filter === "open" ? OPEN_STATES : [filter.toUpperCase()];
  const rows = await db.select({ t: supportTicketsTable, email: usersTable.email, firstName: usersTable.firstName, lastName: usersTable.lastName })
    .from(supportTicketsTable).innerJoin(usersTable, eq(usersTable.id, supportTicketsTable.userId))
    .where(statuses ? inArray(supportTicketsTable.status, statuses) : undefined)
    .orderBy(desc(supportTicketsTable.lastMessageAt)).limit(200);
  const { rows: counts } = await db.execute(sql`select status, count(*)::int as n from support_tickets group by status`);
  res.json({
    tickets: rows.map((r) => ({ ...mapTicket(r.t), user: { id: r.t.userId, email: r.email, name: `${r.firstName} ${r.lastName}`.trim() } })),
    counts: Object.fromEntries((counts as { status: string; n: number }[]).map((c) => [c.status, c.n])),
  });
});

router.get("/tickets/:id", async (req, res) => {
  res.json(await detail(req.params.id));
});

router.post("/tickets/:id/messages", async (req, res) => {
  const row = await load(req.params.id);
  if (row.t.status === "CLOSED") throw new HttpError(409, "This ticket is closed");
  const message = text(req.body?.body, "Reply", 5000);
  const resolve = req.body?.resolve === true;
  const status = resolve ? "RESOLVED" : "PENDING_USER";
  await db.transaction(async (tx) => {
    await tx.insert(supportMessagesTable).values({ id: generateId("tmsg"), ticketId: row.t.id, authorRole: "ADMIN", authorId: req.user!.userId, body: message });
    await tx.update(supportTicketsTable).set({ status, lastMessageAt: new Date() }).where(eq(supportTicketsTable.id, row.t.id));
    await tx.insert(auditLogsTable).values({
      id: generateId("aud"), adminId: req.user!.userId, action: "SUPPORT_REPLY", targetType: "support_ticket", targetId: row.t.id,
      ipAddress: req.ip ?? "", userAgent: req.headers["user-agent"] ?? null, beforeState: { status: row.t.status }, afterState: { status },
    });
  });
  void sendEmail("supportReplyUser", row.email, {
    userName: row.firstName ?? "", reference: row.t.reference, subject: row.t.subject, message, resolved: resolve,
    ticketUrl: `${appBaseUrl()}/support/${row.t.id}`,
  }, req.log).catch(() => {});
  res.json(await detail(row.t.id));
});

router.post("/tickets/:id/status", async (req, res) => {
  const row = await load(req.params.id);
  const status = req.body?.status;
  if (!STATUSES.includes(status)) throw new HttpError(400, "Unknown status");
  if (status !== row.t.status) {
    await db.transaction(async (tx) => {
      await tx.update(supportTicketsTable)
        .set({ status, closedAt: status === "CLOSED" ? new Date() : null })
        .where(eq(supportTicketsTable.id, row.t.id));
      await tx.insert(auditLogsTable).values({
        id: generateId("aud"), adminId: req.user!.userId, action: "SUPPORT_STATUS", targetType: "support_ticket", targetId: row.t.id,
        ipAddress: req.ip ?? "", userAgent: req.headers["user-agent"] ?? null, beforeState: { status: row.t.status }, afterState: { status },
      });
    });
  }
  res.json(await detail(row.t.id));
});

export default router;
