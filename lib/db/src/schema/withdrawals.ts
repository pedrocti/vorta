import { pgTable, text, timestamp, numeric, index, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { transactionsTable } from "./transactions";

export const withdrawalStatusEnum = pgEnum("withdrawal_status", ["PENDING", "APPROVED", "REJECTED"]);

export const withdrawalsTable = pgTable(
  "withdrawals",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    status: withdrawalStatusEnum("status").notNull().default("PENDING"),
    asset: text("asset").notNull(),
    network: text("network").notNull(),
    destinationAddress: text("destination_address").notNull(),
    amount: numeric("amount", { precision: 18, scale: 8 }).notNull(),
    reference: text("reference").notNull(),
    transactionId: text("transaction_id").references(() => transactionsTable.id, { onDelete: "set null" }),
    adminNotes: text("admin_notes"),
    rejectionReason: text("rejection_reason"),
    txHash: text("tx_hash"),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    processedBy: text("processed_by").references(() => usersTable.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("withdrawals_user_id_idx").on(table.userId),
    index("withdrawals_status_idx").on(table.status),
    index("withdrawals_created_at_idx").on(table.createdAt),
  ],
);

export const insertWithdrawalSchema = createInsertSchema(withdrawalsTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertWithdrawal = z.infer<typeof insertWithdrawalSchema>;
export type Withdrawal = typeof withdrawalsTable.$inferSelect;
export type WithdrawalStatus = (typeof withdrawalStatusEnum.enumValues)[number];
