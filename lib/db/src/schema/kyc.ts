import { pgTable, text, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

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

export const kycDocumentsTable = pgTable("kyc_documents", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  documentType: kycDocumentTypeEnum("document_type").notNull(),
  fileUrl: text("file_url").notNull(),
  status: kycDocumentStatusEnum("status").notNull().default("PENDING"),
  reviewedBy: text("reviewed_by"),
  reviewNotes: text("review_notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
});

export const insertKycDocumentSchema = createInsertSchema(kycDocumentsTable).omit({
  createdAt: true,
  reviewedAt: true,
});

export type InsertKycDocument = z.infer<typeof insertKycDocumentSchema>;
export type KycDocument = typeof kycDocumentsTable.$inferSelect;
