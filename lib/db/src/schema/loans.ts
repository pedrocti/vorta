import { pgTable, text, timestamp, numeric, integer, index, uniqueIndex, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";

// Loan applications: a user asks for a personal or business loan. An admin reviews
// it and contacts the client for the next step. Applying is not approval, and
// nothing here lends or moves money.
//   SUBMITTED  new, waiting for review
//   IN_REVIEW  an admin is looking at it
//   CONTACTED  the team has reached out for the next step
//   APPROVED   approved in principle (the next steps happen with the team)
//   DECLINED   not approved
//   WITHDRAWN  the user withdrew it
export const loanApplicationsTable = pgTable(
  "loan_applications",
  {
    id: text("id").primaryKey(),
    reference: text("reference").notNull(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    loanType: text("loan_type").notNull(),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("USD"),
    termMonths: integer("term_months").notNull(),
    purpose: text("purpose").notNull(),
    employmentStatus: text("employment_status"),
    monthlyIncomeBand: text("monthly_income_band"),
    businessName: text("business_name"),
    businessRegistration: text("business_registration"),
    businessYears: text("business_years"),
    monthlyRevenueBand: text("monthly_revenue_band"),
    contactPhone: text("contact_phone"),
    preferredContact: text("preferred_contact").notNull().default("EMAIL"),
    status: text("status").notNull().default("SUBMITTED"),
    userNote: text("user_note"),
    adminNote: text("admin_note"),
    termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }).notNull(),
    reviewedBy: text("reviewed_by").references(() => usersTable.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("loan_applications_reference_idx").on(table.reference),
    index("loan_applications_user_id_idx").on(table.userId, table.createdAt),
    index("loan_applications_status_idx").on(table.status, table.createdAt),
    check("loan_applications_type_check", sql`${table.loanType} in ('PERSONAL', 'BUSINESS')`),
    check("loan_applications_status_check", sql`${table.status} in ('SUBMITTED', 'IN_REVIEW', 'CONTACTED', 'APPROVED', 'DECLINED', 'WITHDRAWN')`),
    check("loan_applications_contact_check", sql`${table.preferredContact} in ('EMAIL', 'PHONE', 'WHATSAPP')`),
    check("loan_applications_amount_check", sql`${table.amount} > 0`),
    check("loan_applications_term_check", sql`${table.termMonths} between 1 and 120`),
    check("loan_applications_business_check", sql`${table.loanType} <> 'BUSINESS' or ${table.businessName} is not null`),
  ],
);

export type LoanApplication = typeof loanApplicationsTable.$inferSelect;
