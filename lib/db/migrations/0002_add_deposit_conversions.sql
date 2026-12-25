CREATE TABLE "deposit_conversions" (
	"id" text PRIMARY KEY NOT NULL,
	"transaction_id" text NOT NULL,
	"user_id" text NOT NULL,
	"deposit_session_id" text,
	"original_asset" text NOT NULL,
	"original_network" text NOT NULL,
	"original_amount" numeric(38, 18) NOT NULL,
	"method" text NOT NULL,
	"usd_rate" numeric(28, 10),
	"rate_source" text NOT NULL,
	"usd_credit" numeric(18, 2) NOT NULL,
	"approved_by" text NOT NULL,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note" text,
	CONSTRAINT "deposit_conversions_method_check" CHECK ("deposit_conversions"."method" in ('RATE', 'EXACT_USD')),
	CONSTRAINT "deposit_conversions_original_amount_check" CHECK ("deposit_conversions"."original_amount" > 0),
	CONSTRAINT "deposit_conversions_usd_credit_check" CHECK ("deposit_conversions"."usd_credit" > 0),
	CONSTRAINT "deposit_conversions_rate_check" CHECK (("deposit_conversions"."method" = 'RATE' and "deposit_conversions"."usd_rate" > 0) or ("deposit_conversions"."method" = 'EXACT_USD' and "deposit_conversions"."usd_rate" is null))
);
--> statement-breakpoint
ALTER TABLE "deposit_conversions" ADD CONSTRAINT "deposit_conversions_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deposit_conversions" ADD CONSTRAINT "deposit_conversions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deposit_conversions" ADD CONSTRAINT "deposit_conversions_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "deposit_conversions_transaction_id_idx" ON "deposit_conversions" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "deposit_conversions_user_id_idx" ON "deposit_conversions" USING btree ("user_id");