import { pgTable, text, timestamp, numeric, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { transactionsTable } from "./transactions";

// A deposit made through a merchant the admin nominates:
//   REQUESTED          user asked to deposit an amount in a currency
//   INSTRUCTIONS_SENT  admin replied with the merchant's details and requirements
//   PAID               user says they have paid, with a reference
//   APPROVED           admin verified it and credited USD (see deposit_conversions)
//   REJECTED / CANCELLED  closed without a credit
export const merchantDepositsTable = pgTable(
  "merchant_deposits",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("REQUESTED"),

    // What the user wants to deposit.
    requestedAmount: numeric("requested_amount", { precision: 18, scale: 2 }).notNull(),
    currency: text("currency").notNull(),
    userNote: text("user_note"),

    // The admin's reply.
    merchantName: text("merchant_name"),
    merchantDetails: text("merchant_details"),
    instructions: text("instructions"),
    instructionsBy: text("instructions_by").references(() => usersTable.id, { onDelete: "restrict" }),
    instructionsAt: timestamp("instructions_at", { withTimezone: true }),

    // The user's confirmation of payment.
    paymentReference: text("payment_reference"),
    paymentNote: text("payment_note"),
    paidAt: timestamp("paid_at", { withTimezone: true }),

    // The outcome.
    transactionId: text("transaction_id").references(() => transactionsTable.id, { onDelete: "restrict" }),
    decidedBy: text("decided_by").references(() => usersTable.id, { onDelete: "restrict" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("merchant_deposits_user_id_idx").on(table.userId),
    index("merchant_deposits_status_idx").on(table.status),
    check(
      "merchant_deposits_status_check",
      sql`${table.status} in ('REQUESTED', 'INSTRUCTIONS_SENT', 'PAID', 'APPROVED', 'REJECTED', 'CANCELLED')`,
    ),
    check("merchant_deposits_amount_check", sql`${table.requestedAmount} > 0`),
  ],
);

export type MerchantDeposit = typeof merchantDepositsTable.$inferSelect;
export type MerchantDepositStatus = "REQUESTED" | "INSTRUCTIONS_SENT" | "PAID" | "APPROVED" | "REJECTED" | "CANCELLED";
