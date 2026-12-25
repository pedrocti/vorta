import { pgTable, text, timestamp, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";

// Support tickets: a user opens one by category, then the user and the support
// team exchange messages until it is resolved or closed.
//   OPEN          waiting for the support team
//   PENDING_USER  support replied; waiting for the user
//   RESOLVED      support marked it solved (a user reply reopens it)
//   CLOSED        finished; no more replies
export const supportTicketsTable = pgTable(
  "support_tickets",
  {
    id: text("id").primaryKey(),
    reference: text("reference").notNull(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    subject: text("subject").notNull(),
    status: text("status").notNull().default("OPEN"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("support_tickets_reference_idx").on(table.reference),
    index("support_tickets_user_id_idx").on(table.userId),
    index("support_tickets_status_idx").on(table.status, table.lastMessageAt),
    check("support_tickets_status_check", sql`${table.status} in ('OPEN', 'PENDING_USER', 'RESOLVED', 'CLOSED')`),
    check(
      "support_tickets_category_check",
      sql`${table.category} in ('ACCOUNT', 'DEPOSIT', 'WITHDRAWAL', 'TRANSFER', 'SAVINGS', 'CARD', 'KYC', 'OTHER')`,
    ),
  ],
);

export const supportMessagesTable = pgTable(
  "support_messages",
  {
    id: text("id").primaryKey(),
    ticketId: text("ticket_id").notNull().references(() => supportTicketsTable.id, { onDelete: "cascade" }),
    authorRole: text("author_role").notNull(),
    authorId: text("author_id").references(() => usersTable.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("support_messages_ticket_id_idx").on(table.ticketId, table.createdAt),
    check("support_messages_role_check", sql`${table.authorRole} in ('USER', 'ADMIN', 'SYSTEM')`),
  ],
);

export type SupportTicket = typeof supportTicketsTable.$inferSelect;
export type SupportMessage = typeof supportMessagesTable.$inferSelect;
