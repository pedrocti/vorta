import { pgTable, text, timestamp, numeric, integer, boolean, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const depositWalletsTable = pgTable(
  "deposit_wallets",
  {
    id: text("id").primaryKey(),
    asset: text("asset").notNull(),
    network: text("network").notNull(),
    address: text("address").notNull(),
    label: text("label"),
    isActive: boolean("is_active").notNull().default(true),
    minDeposit: numeric("min_deposit", { precision: 18, scale: 8 }).notNull().default("0"),
    confirmationsRequired: integer("confirmations_required").notNull().default(1),
    withdrawEnabled: boolean("withdraw_enabled").notNull().default(true),
    maxWithdrawPerTxUnverified: numeric("max_withdraw_per_tx_unverified", { precision: 18, scale: 8 }),
    maxWithdrawPerTxVerified: numeric("max_withdraw_per_tx_verified", { precision: 18, scale: 8 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("deposit_wallets_asset_network_idx").on(table.asset, table.network)],
);

export const insertDepositWalletSchema = createInsertSchema(depositWalletsTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertDepositWallet = z.infer<typeof insertDepositWalletSchema>;
export type DepositWallet = typeof depositWalletsTable.$inferSelect;
