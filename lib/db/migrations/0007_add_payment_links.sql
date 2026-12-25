CREATE TABLE "payment_links" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"reference" text NOT NULL,
	"created_by" text,
	"user_id" text,
	"concierge_request_id" text,
	"client_name" text NOT NULL,
	"client_email" text,
	"title" text NOT NULL,
	"description" text,
	"amount" numeric(18, 8) NOT NULL,
	"currency" text NOT NULL,
	"method" text NOT NULL,
	"crypto_asset" text,
	"crypto_network" text,
	"crypto_address" text,
	"merchant_name" text,
	"payment_details" text,
	"expires_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"payer_reference" text,
	"payer_note" text,
	"submitted_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"confirmed_by" text,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"edit_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_links_status_check" CHECK ("payment_links"."status" in ('ACTIVE', 'SUBMITTED', 'CONFIRMED', 'CANCELLED')),
	CONSTRAINT "payment_links_method_check" CHECK ("payment_links"."method" in ('CRYPTO', 'MERCHANT')),
	CONSTRAINT "payment_links_currency_check" CHECK ("payment_links"."currency" in ('USD', 'USDT', 'USDC', 'BTC', 'ETH', 'EUR', 'GBP')),
	CONSTRAINT "payment_links_amount_check" CHECK ("payment_links"."amount" > 0),
	CONSTRAINT "payment_links_method_details_check" CHECK (("payment_links"."method" = 'CRYPTO' and "payment_links"."crypto_address" is not null and "payment_links"."crypto_asset" is not null)
       or ("payment_links"."method" = 'MERCHANT' and "payment_links"."payment_details" is not null))
);
--> statement-breakpoint
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_concierge_request_id_concierge_requests_id_fk" FOREIGN KEY ("concierge_request_id") REFERENCES "public"."concierge_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_links_code_idx" ON "payment_links" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_links_reference_idx" ON "payment_links" USING btree ("reference");--> statement-breakpoint
CREATE INDEX "payment_links_user_id_idx" ON "payment_links" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "payment_links_status_idx" ON "payment_links" USING btree ("status","created_at");