import { pgTable, text, timestamp, numeric, integer, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { conciergeRequestsTable } from "./concierge";

// Payment links: an admin bills a client (usually for a concierge service). The
// client opens /pay/<code>, sees what it's for, how to pay (a crypto wallet or a
// merchant's details) and until when, then tells us they've paid with a
// reference. An admin checks it and confirms. Nothing here moves balances.
//   ACTIVE     open for payment (expired once expires_at passes)
//   SUBMITTED  the client says they've paid; waiting for an admin to check
//   CONFIRMED  an admin confirmed the payment arrived
//   CANCELLED  withdrawn by an admin
export const paymentLinksTable = pgTable(
  "payment_links",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    reference: text("reference").notNull(),
    createdBy: text("created_by").references(() => usersTable.id, { onDelete: "set null" }),
    userId: text("user_id").references(() => usersTable.id, { onDelete: "set null" }),
    conciergeRequestId: text("concierge_request_id").references(() => conciergeRequestsTable.id, { onDelete: "set null" }),
    clientName: text("client_name").notNull(),
    clientEmail: text("client_email"),
    title: text("title").notNull(),
    description: text("description"),
    amount: numeric("amount", { precision: 18, scale: 8 }).notNull(),
    currency: text("currency").notNull(),
    method: text("method").notNull(),
    cryptoAsset: text("crypto_asset"),
    cryptoNetwork: text("crypto_network"),
    cryptoAddress: text("crypto_address"),
    merchantName: text("merchant_name"),
    paymentDetails: text("payment_details"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("ACTIVE"),
    payerReference: text("payer_reference"),
    payerNote: text("payer_note"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    confirmedBy: text("confirmed_by").references(() => usersTable.id, { onDelete: "set null" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    editCount: integer("edit_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("payment_links_code_idx").on(table.code),
    uniqueIndex("payment_links_reference_idx").on(table.reference),
    index("payment_links_user_id_idx").on(table.userId),
    index("payment_links_status_idx").on(table.status, table.createdAt),
    check("payment_links_status_check", sql`${table.status} in ('ACTIVE', 'SUBMITTED', 'CONFIRMED', 'CANCELLED')`),
    check("payment_links_method_check", sql`${table.method} in ('CRYPTO', 'MERCHANT')`),
    check("payment_links_currency_check", sql`${table.currency} in ('USD', 'USDT', 'USDC', 'BTC', 'ETH', 'EUR', 'GBP')`),
    check("payment_links_amount_check", sql`${table.amount} > 0`),
    check(
      "payment_links_method_details_check",
      sql`(${table.method} = 'CRYPTO' and ${table.cryptoAddress} is not null and ${table.cryptoAsset} is not null)
       or (${table.method} = 'MERCHANT' and ${table.paymentDetails} is not null)`,
    ),
  ],
);

export type PaymentLink = typeof paymentLinksTable.$inferSelect;
