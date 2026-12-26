import { pgTable, text, timestamp, integer, boolean, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Single-row config table (enforced via app logic, id="default")
export const smtpSettingsTable = pgTable("smtp_settings", {
  id: text("id").primaryKey().default("default"),
  // SMTP, or RESEND (Resend's HTTPS API: works where SMTP ports are blocked, as on
  // Railway's Hobby plan). For Resend the API key is kept in password_encrypted.
  provider: text("provider").notNull().default("SMTP"),
  host: text("host").notNull(),
  port: integer("port").notNull().default(465),
  secure: boolean("secure").notNull().default(true),
  username: text("username").notNull(),
  passwordEncrypted: text("password_encrypted").notNull(),
  fromAddress: text("from_address").notNull(),
  fromName: text("from_name").notNull().default("Vorta"),
  enabled: boolean("enabled").notNull().default(false),
  lastTestedAt: timestamp("last_tested_at", { withTimezone: true }),
  lastTestStatus: text("last_test_status"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [check("smtp_settings_provider_check", sql`${t.provider} in ('SMTP', 'RESEND')`)]);

export const insertSmtpSettingsSchema = createInsertSchema(smtpSettingsTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertSmtpSettings = z.infer<typeof insertSmtpSettingsSchema>;
export type SmtpSettings = typeof smtpSettingsTable.$inferSelect;
