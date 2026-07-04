import { pgTable, text, timestamp, integer, boolean, jsonb, pgEnum, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

// ============================================================================
// Enums
// ============================================================================

export const kycDocumentTypeEnum = pgEnum("kyc_document_type", [
  "ID_FRONT",
  "ID_BACK",
  "PROOF_OF_ADDRESS",
  "SELFIE",
]);

export const kycDocumentStatusEnum = pgEnum("kyc_document_status", [
  "PENDING",
  "APPROVED",
  "REJECTED",
]);

export const kycProfileStatusEnum = pgEnum("kyc_profile_status", [
  "DRAFT",       // in progress, user still filling
  "SUBMITTED",   // user completed all steps, awaiting review
  "APPROVED",
  "REJECTED",
]);

export const employmentStatusEnum = pgEnum("employment_status", [
  "EMPLOYED",
  "SELF_EMPLOYED",
  "STUDENT",
  "RETIRED",
  "UNEMPLOYED",
  "OTHER",
]);

export const sourceOfFundsEnum = pgEnum("source_of_funds", [
  "SALARY",
  "BUSINESS_INCOME",
  "INVESTMENTS",
  "INHERITANCE",
  "GIFT",
  "SAVINGS",
  "OTHER",
]);

export const monthlyVolumeEnum = pgEnum("monthly_volume_band", [
  "UNDER_1K",
  "1K_TO_10K",
  "10K_TO_50K",
  "50K_TO_250K",
  "OVER_250K",
]);

export const accountPurposeEnum = pgEnum("account_purpose", [
  "PERSONAL_INVESTMENT",
  "TRADING",
  "SAVINGS",
  "REMITTANCES",
  "BUSINESS",
  "OTHER",
]);

export const taxResidencyEnum = pgEnum("primary_tax_residency", [
  "US",   // US person: SSN or ITIN required
  "UK",   // UK person: National Insurance Number
  "OTHER", // other country: local TIN
]);

// ============================================================================
// KYC Profile — one row per user, holds all their KYC data
// ============================================================================
// COMPLIANCE: This schema collects sensitive PII (SSN/TIN, DOB, address).
// See lib/kyc-crypto for tax-ID encryption. Fields ending in _cipher store
// AES-256-GCM ciphertext; matching *_last4 fields hold plaintext last 4 digits
// for display. Retention: US law generally requires KYC records 5y after
// account closure. See retention_expires_at.

export const kycProfilesTable = pgTable(
  "kyc_profiles",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }).unique(),

    status: kycProfileStatusEnum("status").notNull().default("DRAFT"),

    // --- Personal information ---
    legalFirstName: text("legal_first_name"),
    legalMiddleName: text("legal_middle_name"),
    legalLastName: text("legal_last_name"),
    dateOfBirth: text("date_of_birth"), // ISO 8601 date "YYYY-MM-DD"
    nationality: text("nationality"),   // ISO 3166-1 alpha-2 country code
    countryOfResidence: text("country_of_residence"), // ISO 3166-1 alpha-2

    // --- Address ---
    addressLine1: text("address_line1"),
    addressLine2: text("address_line2"),
    addressCity: text("address_city"),
    addressStateRegion: text("address_state_region"),
    addressPostcode: text("address_postcode"),
    addressCountry: text("address_country"), // ISO 3166-1 alpha-2

    // --- Contact ---
    phoneCountryCode: text("phone_country_code"),
    phoneNumber: text("phone_number"),

    // --- Employment & financial ---
    occupation: text("occupation"),
    employmentStatus: employmentStatusEnum("employment_status"),
    employerName: text("employer_name"),
    sourceOfFunds: sourceOfFundsEnum("source_of_funds"),
    sourceOfFundsOther: text("source_of_funds_other"), // free text if "OTHER"
    monthlyVolumeBand: monthlyVolumeEnum("monthly_volume_band"),
    accountPurpose: accountPurposeEnum("account_purpose"),
    accountPurposeOther: text("account_purpose_other"),

    // --- Tax residency ---
    primaryTaxResidency: taxResidencyEnum("primary_tax_residency"),
    taxIdCipher: text("tax_id_cipher"),  // encrypted SSN/NIN/TIN (see lib/kyc-crypto)
    taxIdLast4: text("tax_id_last4"),    // plaintext last 4 for display
    additionalTaxResidencies: jsonb("additional_tax_residencies"), // e.g. [{country:"UK",tin_cipher:"…",tin_last4:"…"}]

    // --- Declarations ---
    isPep: boolean("is_pep").default(false),
    pepDetails: text("pep_details"),
    isSanctioned: boolean("is_sanctioned").default(false),
    sanctionedDetails: text("sanctioned_details"),
    isBeneficialOwner: boolean("is_beneficial_owner").default(true),

    // --- Consents (with timestamps) ---
    consentTermsAt: timestamp("consent_terms_at", { withTimezone: true }),
    consentPrivacyAt: timestamp("consent_privacy_at", { withTimezone: true }),
    consentKycProcessingAt: timestamp("consent_kyc_processing_at", { withTimezone: true }),
    consentRescreeningAt: timestamp("consent_rescreening_at", { withTimezone: true }),
    truthAttestationAt: timestamp("truth_attestation_at", { withTimezone: true }),

    // --- Sanctions screening (populated by OFAC stub / real provider) ---
    // COMPLIANCE: production launch requires real sanctions screening service integration
    screeningResult: text("screening_result"), // "PASS" | "REVIEW" | "FAIL"
    screeningNotes: text("screening_notes"),
    screeningPerformedAt: timestamp("screening_performed_at", { withTimezone: true }),

    // --- Review workflow ---
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    reviewedBy: text("reviewed_by").references(() => usersTable.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNotes: text("review_notes"),
    rejectionReason: text("rejection_reason"),

    // --- Retention ---
    // COMPLIANCE: default null; set to submitted_at + 5y (or per jurisdiction) at approve/reject time.
    retentionExpiresAt: timestamp("retention_expires_at", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("kyc_profiles_user_id_idx").on(table.userId),
    index("kyc_profiles_status_idx").on(table.status),
    index("kyc_profiles_submitted_at_idx").on(table.submittedAt),
  ],
);

// ============================================================================
// KYC Documents — child rows under kyc_profiles
// ============================================================================
// After migration, profile_id is required (a doc must belong to a profile).
// Documents still have their own status so admin can approve some and reject
// others, forcing a per-document resubmit while keeping the rest.

export const kycDocumentsTable = pgTable(
  "kyc_documents",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    profileId: text("profile_id").references(() => kycProfilesTable.id, { onDelete: "cascade" }),
    documentType: kycDocumentTypeEnum("document_type").notNull(),
    storageKey: text("storage_key").notNull(),
    originalFilename: text("original_filename").notNull(),
    contentType: text("content_type").notNull(),
    fileSize: integer("file_size").notNull(),
    status: kycDocumentStatusEnum("status").notNull().default("PENDING"),
    reviewedBy: text("reviewed_by"),
    reviewNotes: text("review_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (table) => [
    index("kyc_documents_user_id_idx").on(table.userId),
    index("kyc_documents_profile_id_idx").on(table.profileId),
    index("kyc_documents_status_idx").on(table.status),
  ],
);

// ============================================================================
// Zod schemas & types
// ============================================================================

export const insertKycProfileSchema = createInsertSchema(kycProfilesTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertKycProfile = z.infer<typeof insertKycProfileSchema>;
export type KycProfile = typeof kycProfilesTable.$inferSelect;
export type KycProfileStatus = (typeof kycProfileStatusEnum.enumValues)[number];

export const insertKycDocumentSchema = createInsertSchema(kycDocumentsTable).omit({
  createdAt: true,
  reviewedAt: true,
});
export type InsertKycDocument = z.infer<typeof insertKycDocumentSchema>;
export type KycDocument = typeof kycDocumentsTable.$inferSelect;
export type KycDocumentType = (typeof kycDocumentTypeEnum.enumValues)[number];
export type KycDocumentStatus = (typeof kycDocumentStatusEnum.enumValues)[number];

export type EmploymentStatus = (typeof employmentStatusEnum.enumValues)[number];
export type SourceOfFunds = (typeof sourceOfFundsEnum.enumValues)[number];
export type MonthlyVolumeBand = (typeof monthlyVolumeEnum.enumValues)[number];
export type AccountPurpose = (typeof accountPurposeEnum.enumValues)[number];
export type PrimaryTaxResidency = (typeof taxResidencyEnum.enumValues)[number];
