import { pgTable, text, timestamp, numeric, json, index, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { walletsTable } from "./wallets";
import { currencyEnum } from "./wallets";

export const transactionTypeEnum = pgEnum("transaction_type", [
  "DEPOSIT",
  "WITHDRAWAL",
  "TRANSFER_IN",
  "TRANSFER_OUT",
  "INVESTMENT",
  "ROI_CREDIT",
  "GIFT_SENT",
  "GIFT_RECEIVED",
  "FLIGHT_PURCHASE",
  "TICKET_PURCHASE",
  "FEE",
  "REFUND",
  "BILL_PAYMENT",
  "CONVERSION",
  "SAVINGS_DEPOSIT",
  "SAVINGS_WITHDRAWAL",
]);

export const transactionStatusEnum = pgEnum("transaction_status", [
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);

export const transactionsTable = pgTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    walletId: text("wallet_id").notNull().references(() => walletsTable.id, { onDelete: "cascade" }),
    type: transactionTypeEnum("type").notNull(),
    status: transactionStatusEnum("status").notNull().default("PENDING"),
    amount: numeric("amount", { precision: 18, scale: 8 }).notNull(),
    currency: currencyEnum("currency").notNull(),
    balanceBefore: numeric("balance_before", { precision: 18, scale: 8 }).notNull(),
    balanceAfter: numeric("balance_after", { precision: 18, scale: 8 }).notNull(),
    reference: text("reference").notNull().unique(),
    description: text("description"),
    metadata: json("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("transactions_user_id_idx").on(table.userId),
    index("transactions_reference_idx").on(table.reference),
    index("transactions_created_at_idx").on(table.createdAt),
  ],
);

export const insertTransactionSchema = createInsertSchema(transactionsTable).omit({
  createdAt: true,
});

export type InsertTransaction = z.infer<typeof insertTransactionSchema>;
export type Transaction = typeof transactionsTable.$inferSelect;
