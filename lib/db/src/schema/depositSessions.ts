import { pgTable, text, timestamp, index, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { depositWalletsTable } from "./depositWallets";
import { transactionsTable } from "./transactions";

export const depositSessionStatusEnum = pgEnum("deposit_session_status", [
  "ACTIVE",
  "EXPIRED",
  "CONFIRMED",
  "CANCELLED",
]);

export const depositSessionsTable = pgTable(
  "deposit_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    walletId: text("wallet_id").notNull().references(() => depositWalletsTable.id, { onDelete: "restrict" }),
    asset: text("asset").notNull(),
    network: text("network").notNull(),
    address: text("address").notNull(),
    status: depositSessionStatusEnum("status").notNull().default("ACTIVE"),
    transactionId: text("transaction_id").references(() => transactionsTable.id, { onDelete: "set null" }),
    userConfirmedAt: timestamp("user_confirmed_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("deposit_sessions_user_id_idx").on(table.userId),
    index("deposit_sessions_status_idx").on(table.status),
    index("deposit_sessions_expires_at_idx").on(table.expiresAt),
  ],
);

export const insertDepositSessionSchema = createInsertSchema(depositSessionsTable).omit({
  createdAt: true,
});
export type InsertDepositSession = z.infer<typeof insertDepositSessionSchema>;
export type DepositSession = typeof depositSessionsTable.$inferSelect;
