import { pgTable, text, timestamp, pgEnum, index, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

// COMPLIANCE: Card issuance flows through our BIN sponsor partner.
// The partner holds all PAN/CVV. We store only display data (last4, expiry, brand).

export const cardApplicationStatusEnum = pgEnum("card_application_status", [
  "PENDING",     // user submitted, awaiting admin review
  "APPROVED",    // admin approved, card ordered from partner
  "SHIPPED",     // physical card in transit
  "ACTIVE",      // card is live and usable
  "SUSPENDED",   // temporarily frozen (fraud, request, dispute)
  "CLOSED",      // permanently closed
  "DECLINED",    // application rejected
  "EXPIRED",     // card reached expiry
]);

export const cardApplicationsTable = pgTable(
  "card_applications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),

    // Application data — what user submitted
    cardholderName: text("cardholder_name").notNull(),  // as they want it embossed
    shippingAddress: jsonb("shipping_address").notNull(),  // { line1, line2?, city, region?, postcode, country }
    pinPreference: text("pin_preference"),  // "auto" | "custom-set-later"

    status: cardApplicationStatusEnum("status").notNull().default("PENDING"),

    // Card display data (populated by admin at approval time — never full PAN)
    cardBrand: text("card_brand"),       // "VISA" | "MASTERCARD"
    cardLast4: text("card_last4"),       // "4321"
    cardExpiry: text("card_expiry"),     // "12/28"
    partnerCardId: text("partner_card_id"),  // Marqeta/Lithic/Stripe issuing card id — internal reference

    // Review workflow
    reviewedBy: text("reviewed_by").references(() => usersTable.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    declineReason: text("decline_reason"),
    reviewerNotes: text("reviewer_notes"),

    // Lifecycle timestamps
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    suspensionReason: text("suspension_reason"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    closureReason: text("closure_reason"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("card_applications_user_id_idx").on(table.userId),
    index("card_applications_status_idx").on(table.status),
    index("card_applications_created_at_idx").on(table.createdAt),
  ],
);

export const insertCardApplicationSchema = createInsertSchema(cardApplicationsTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertCardApplication = z.infer<typeof insertCardApplicationSchema>;
export type CardApplication = typeof cardApplicationsTable.$inferSelect;
export type CardApplicationStatus = (typeof cardApplicationStatusEnum.enumValues)[number];
