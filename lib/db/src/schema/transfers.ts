import { pgTable, text, timestamp, numeric, pgEnum, index, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const transferDestinationTypeEnum = pgEnum("transfer_destination_type", [
  "INTERNAL_USER",
  "CRYPTO_WALLET",
  "BANK_WIRE",
  "ACH",
  "SEPA_INTERNATIONAL",
  "ONLINE_PAYMENT",
]);

export const transferStatusEnum = pgEnum("transfer_status", [
  "NEW",
  "REVIEWING",
  "QUOTED",
  "PAID_HOLDING",
  "PROCESSING",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
]);

export const transferRequestsTable = pgTable(
  "transfer_requests",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),

    // What the user wants to send
    sourceCurrency: text("source_currency").notNull(),         // USDT, EUR, USD, GBP, etc.
    sourceAmount: numeric("source_amount", { precision: 18, scale: 8 }).notNull(),

    // Where it's going
    destinationType: transferDestinationTypeEnum("destination_type").notNull(),
    destinationDetails: jsonb("destination_details").notNull(), // type-specific fields
    // e.g. CRYPTO_WALLET: { network, address, tag? }
    //      BANK_WIRE: { bankName, holderName, accountNumber, swiftBic, holderAddress, bankCountry }
    //      ACH: { routingNumber, accountNumber, accountType, holderName }
    //      SEPA_INTERNATIONAL: { iban, bic, holderName, holderAddress, holderCountry }
    //      ONLINE_PAYMENT: { provider, identifier, notes }

    // What admin sets after review
    status: transferStatusEnum("status").notNull().default("NEW"),
    quotedFee: numeric("quoted_fee", { precision: 18, scale: 8 }),        // additional fee on top of amount
    quotedTotal: numeric("quoted_total", { precision: 18, scale: 8 }),    // sourceAmount + quotedFee
    quotedAt: timestamp("quoted_at", { withTimezone: true }),
    quoteNotes: text("quote_notes"),

    // Payment lifecycle
    heldAmount: numeric("held_amount", { precision: 18, scale: 8 }),      // amount debited & held
    heldAt: timestamp("held_at", { withTimezone: true }),

    // Fulfillment
    assignedAdminId: text("assigned_admin_id").references(() => usersTable.id, { onDelete: "set null" }),
    processingStartedAt: timestamp("processing_started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    fulfillmentReference: text("fulfillment_reference"), // external tx hash, wire ref, etc.
    fulfillmentNotes: text("fulfillment_notes"),

    // Rejection / cancellation
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),

    // User-facing message (short label for what they're sending)
    userMemo: text("user_memo"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("transfer_requests_user_id_idx").on(table.userId),
    index("transfer_requests_status_idx").on(table.status),
    index("transfer_requests_dest_type_idx").on(table.destinationType),
    index("transfer_requests_created_at_idx").on(table.createdAt),
  ],
);

export const insertTransferRequestSchema = createInsertSchema(transferRequestsTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertTransferRequest = z.infer<typeof insertTransferRequestSchema>;
export type TransferRequest = typeof transferRequestsTable.$inferSelect;
export type TransferDestinationType = (typeof transferDestinationTypeEnum.enumValues)[number];
export type TransferStatus = (typeof transferStatusEnum.enumValues)[number];
