import { pgTable, text, timestamp, numeric, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { transactionsTable } from "./transactions";

// One row per user deposit converted to USD at admin approval. The unique
// transaction_id means the same deposit can never be converted twice, and
// RESTRICT means the record cannot disappear with its transaction.
export const depositConversionsTable = pgTable(
  "deposit_conversions",
  {
    id: text("id").primaryKey(),
    transactionId: text("transaction_id")
      .notNull()
      .references(() => transactionsTable.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "restrict" }),
    depositSessionId: text("deposit_session_id"),
    originalAsset: text("original_asset").notNull(),
    originalNetwork: text("original_network").notNull(),
    // The amount the admin verified as received, in the deposited asset.
    originalAmount: numeric("original_amount", { precision: 38, scale: 18 }).notNull(),
    // RATE: usd_credit = round(original_amount * usd_rate, 2). EXACT_USD: entered directly.
    method: text("method").notNull(),
    usdRate: numeric("usd_rate", { precision: 28, scale: 10 }),
    rateSource: text("rate_source").notNull(),
    usdCredit: numeric("usd_credit", { precision: 18, scale: 2 }).notNull(),
    approvedBy: text("approved_by")
      .notNull()
      .references(() => usersTable.id, { onDelete: "restrict" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }).notNull().defaultNow(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("deposit_conversions_transaction_id_idx").on(table.transactionId),
    index("deposit_conversions_user_id_idx").on(table.userId),
    check("deposit_conversions_method_check", sql`${table.method} in ('RATE', 'EXACT_USD')`),
    check("deposit_conversions_original_amount_check", sql`${table.originalAmount} > 0`),
    check("deposit_conversions_usd_credit_check", sql`${table.usdCredit} > 0`),
    check(
      "deposit_conversions_rate_check",
      sql`(${table.method} = 'RATE' and ${table.usdRate} > 0) or (${table.method} = 'EXACT_USD' and ${table.usdRate} is null)`,
    ),
  ],
);

export type DepositConversion = typeof depositConversionsTable.$inferSelect;
