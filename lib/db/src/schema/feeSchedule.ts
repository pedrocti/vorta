import { pgTable, text, numeric, boolean, timestamp } from "drizzle-orm/pg-core";

export const feeScheduleTable = pgTable("fee_schedule", {
  key: text("key").primaryKey(),
  label: text("label").notNull(),
  category: text("category").notNull(),
  percentageRate: numeric("percentage_rate", { precision: 6, scale: 3 }).notNull().default("0"),
  enabled: boolean("enabled").notNull().default(true),
  description: text("description"),
  lastUpdatedBy: text("last_updated_by"),
  lastUpdatedAt: timestamp("last_updated_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type FeeScheduleRow = typeof feeScheduleTable.$inferSelect;
export type FeeScheduleInsert = typeof feeScheduleTable.$inferInsert;
