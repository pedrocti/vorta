import { pgTable, text, timestamp, numeric, integer, jsonb, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { walletsTable } from "./wallets";
import { transactionsTable } from "./transactions";

// The permanent record of moving legacy balances (USDT, EUR, GBP) into each
// user's USD wallet. One row per run; nothing here is ever updated or deleted.
// RESTRICT on every reference keeps the record even if other rows change.
export const balanceMigrationsTable = pgTable(
  "balance_migrations",
  {
    id: text("id").primaryKey(),
    // { "EUR": { "rate": "1.0850", "source": "ECB reference rate 24 Dec" }, ... }
    rates: jsonb("rates").notNull(),
    // null = every user; otherwise the user ids this run was limited to.
    scopeUserIds: jsonb("scope_user_ids"),
    // Hash of the balances the admin previewed. The run refuses if they changed.
    fingerprint: text("fingerprint").notNull(),
    walletCount: integer("wallet_count").notNull(),
    usdTotal: numeric("usd_total", { precision: 18, scale: 2 }).notNull(),
    executedBy: text("executed_by")
      .notNull()
      .references(() => usersTable.id, { onDelete: "restrict" }),
    executedAt: timestamp("executed_at", { withTimezone: true }).notNull().defaultNow(),
    note: text("note"),
  },
  (table) => [
    check("balance_migrations_wallet_count_check", sql`${table.walletCount} > 0`),
    check("balance_migrations_usd_total_check", sql`${table.usdTotal} >= 0`),
  ],
);

// One row per legacy wallet emptied into USD, with both ledger rows.
export const balanceMigrationItemsTable = pgTable(
  "balance_migration_items",
  {
    id: text("id").primaryKey(),
    migrationId: text("migration_id")
      .notNull()
      .references(() => balanceMigrationsTable.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "restrict" }),
    sourceWalletId: text("source_wallet_id")
      .notNull()
      .references(() => walletsTable.id, { onDelete: "restrict" }),
    usdWalletId: text("usd_wallet_id")
      .notNull()
      .references(() => walletsTable.id, { onDelete: "restrict" }),
    currency: text("currency").notNull(),
    originalBalance: numeric("original_balance", { precision: 18, scale: 8 }).notNull(),
    usdRate: numeric("usd_rate", { precision: 28, scale: 10 }).notNull(),
    rateSource: text("rate_source").notNull(),
    // usd_credit = round(original_balance * usd_rate, 2)
    usdCredit: numeric("usd_credit", { precision: 18, scale: 2 }).notNull(),
    debitTransactionId: text("debit_transaction_id")
      .notNull()
      .references(() => transactionsTable.id, { onDelete: "restrict" }),
    creditTransactionId: text("credit_transaction_id")
      .notNull()
      .references(() => transactionsTable.id, { onDelete: "restrict" }),
  },
  (table) => [
    uniqueIndex("balance_migration_items_migration_wallet_idx").on(table.migrationId, table.sourceWalletId),
    index("balance_migration_items_user_id_idx").on(table.userId),
    check("balance_migration_items_currency_check", sql`${table.currency} in ('USDT', 'EUR', 'GBP')`),
    check("balance_migration_items_original_balance_check", sql`${table.originalBalance} > 0`),
    check("balance_migration_items_usd_rate_check", sql`${table.usdRate} > 0`),
    check("balance_migration_items_usd_credit_check", sql`${table.usdCredit} > 0`),
  ],
);

export type BalanceMigration = typeof balanceMigrationsTable.$inferSelect;
export type BalanceMigrationItem = typeof balanceMigrationItemsTable.$inferSelect;
