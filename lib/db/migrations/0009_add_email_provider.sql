ALTER TABLE "smtp_settings" ADD COLUMN IF NOT EXISTS "provider" text DEFAULT 'SMTP' NOT NULL;--> statement-breakpoint
ALTER TABLE "smtp_settings" DROP CONSTRAINT IF EXISTS "smtp_settings_provider_check";--> statement-breakpoint
ALTER TABLE "smtp_settings" ADD CONSTRAINT "smtp_settings_provider_check" CHECK ("smtp_settings"."provider" in ('SMTP', 'RESEND'));
