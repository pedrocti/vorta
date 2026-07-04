import { pgTable, text, timestamp, integer, boolean, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// COMPLIANCE: Invest partners are informational listings only.
// Vorta is not an investment adviser or broker-dealer.
// No compensation is received for listings. See disclaimer on /invest page.

export const investPartnersTable = pgTable(
  "invest_partners",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    logoUrl: text("logo_url"), // Nullable — falls back to initial-in-square
    category: text("category").notNull(),
    description: text("description").notNull(),
    ctaLabel: text("cta_label").notNull().default("Learn more"),
    ctaUrl: text("cta_url").notNull(), // External URL
    displayOrder: integer("display_order").notNull().default(100),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("invest_partners_active_order_idx").on(table.isActive, table.displayOrder),
  ],
);

export const insertInvestPartnerSchema = createInsertSchema(investPartnersTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertInvestPartner = z.infer<typeof insertInvestPartnerSchema>;
export type InvestPartner = typeof investPartnersTable.$inferSelect;
