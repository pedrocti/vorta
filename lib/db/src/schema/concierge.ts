import { pgTable, text, timestamp, numeric, pgEnum, index, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

// COMPLIANCE: Concierge services are offered on user's behalf.
// Fulfillment is manual for MVP — every submission becomes an admin task.
// Money movement follows same USDT-first pattern as deposits/withdrawals.

export const conciergeCategoryEnum = pgEnum("concierge_category", [
  "GIFT",
  "FLIGHT",
  "EVENT",
  "BILL_PAYMENT",
]);

export const conciergeStatusEnum = pgEnum("concierge_status", [
  "NEW",           // user just submitted
  "CLARIFYING",    // admin has questions, waiting on user
  "QUOTED",        // admin proposed price, waiting on user to accept
  "PAID_HOLDING",  // user accepted, funds held from balance
  "FULFILLING",    // admin actively working on it
  "COMPLETED",     // done, funds settled
  "CANCELLED",     // either side backed out, funds released
]);

export const conciergeAuthorRoleEnum = pgEnum("concierge_author_role", [
  "USER",
  "ADMIN",
  "SYSTEM",  // for status-change auto-messages
]);

export const conciergeRequestsTable = pgTable(
  "concierge_requests",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    category: conciergeCategoryEnum("category").notNull(),
    status: conciergeStatusEnum("status").notNull().default("NEW"),

    // Human-readable one-liner (auto-derived from category + details, or admin-editable)
    title: text("title").notNull(),

    // Category-specific structured data — jsonb since fields vary widely
    // Examples:
    //   GIFT: { recipient, occasion, budget_range, delivery_date, notes }
    //   FLIGHT: { origin, destination, depart_date, return_date, passengers, class, notes }
    //   EVENT: { event_name, event_date, city, tickets, notes }
    //   BILL_PAYMENT: { bill_type, provider, account_number, amount, notes }
    details: jsonb("details").notNull(),

    // What the user thinks it'll cost (in USDT)
    estimatedBudget: numeric("estimated_budget", { precision: 18, scale: 8 }),

    // What admin quoted after review (in USDT). Null until admin quotes.
    quotedAmount: numeric("quoted_amount", { precision: 18, scale: 8 }),
    quotedAt: timestamp("quoted_at", { withTimezone: true }),
    quoteNotes: text("quote_notes"),

    // Amount actually debited from user & held (in USDT)
    heldAmount: numeric("held_amount", { precision: 18, scale: 8 }),
    heldAt: timestamp("held_at", { withTimezone: true }),

    // Assigned admin (nullable — starts unassigned)
    assignedAdminId: text("assigned_admin_id").references(() => usersTable.id, { onDelete: "set null" }),

    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancellationReason: text("cancellation_reason"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("concierge_requests_user_id_idx").on(table.userId),
    index("concierge_requests_status_idx").on(table.status),
    index("concierge_requests_category_idx").on(table.category),
    index("concierge_requests_created_at_idx").on(table.createdAt),
  ],
);

export const conciergeMessagesTable = pgTable(
  "concierge_messages",
  {
    id: text("id").primaryKey(),
    requestId: text("request_id").notNull().references(() => conciergeRequestsTable.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => usersTable.id, { onDelete: "set null" }),
    authorRole: conciergeAuthorRoleEnum("author_role").notNull(),
    body: text("body").notNull(),
    // Optional attachments — array of storage keys, same pattern as KYC
    attachments: jsonb("attachments"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("concierge_messages_request_id_idx").on(table.requestId),
    index("concierge_messages_created_at_idx").on(table.createdAt),
  ],
);

export const insertConciergeRequestSchema = createInsertSchema(conciergeRequestsTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertConciergeRequest = z.infer<typeof insertConciergeRequestSchema>;
export type ConciergeRequest = typeof conciergeRequestsTable.$inferSelect;
export type ConciergeCategory = (typeof conciergeCategoryEnum.enumValues)[number];
export type ConciergeStatus = (typeof conciergeStatusEnum.enumValues)[number];

export const insertConciergeMessageSchema = createInsertSchema(conciergeMessagesTable).omit({
  createdAt: true,
});
export type InsertConciergeMessage = z.infer<typeof insertConciergeMessageSchema>;
export type ConciergeMessage = typeof conciergeMessagesTable.$inferSelect;
export type ConciergeAuthorRole = (typeof conciergeAuthorRoleEnum.enumValues)[number];
