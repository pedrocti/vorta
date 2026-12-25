CREATE TABLE "merchant_deposits" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'REQUESTED' NOT NULL,
	"requested_amount" numeric(18, 2) NOT NULL,
	"currency" text NOT NULL,
	"user_note" text,
	"merchant_name" text,
	"merchant_details" text,
	"instructions" text,
	"instructions_by" text,
	"instructions_at" timestamp with time zone,
	"payment_reference" text,
	"payment_note" text,
	"paid_at" timestamp with time zone,
	"transaction_id" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "merchant_deposits_status_check" CHECK ("merchant_deposits"."status" in ('REQUESTED', 'INSTRUCTIONS_SENT', 'PAID', 'APPROVED', 'REJECTED', 'CANCELLED')),
	CONSTRAINT "merchant_deposits_amount_check" CHECK ("merchant_deposits"."requested_amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "merchant_deposits" ADD CONSTRAINT "merchant_deposits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_deposits" ADD CONSTRAINT "merchant_deposits_instructions_by_users_id_fk" FOREIGN KEY ("instructions_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_deposits" ADD CONSTRAINT "merchant_deposits_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_deposits" ADD CONSTRAINT "merchant_deposits_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "merchant_deposits_user_id_idx" ON "merchant_deposits" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "merchant_deposits_status_idx" ON "merchant_deposits" USING btree ("status");