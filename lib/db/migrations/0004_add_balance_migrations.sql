CREATE TABLE "balance_migration_items" (
	"id" text PRIMARY KEY NOT NULL,
	"migration_id" text NOT NULL,
	"user_id" text NOT NULL,
	"source_wallet_id" text NOT NULL,
	"usd_wallet_id" text NOT NULL,
	"currency" text NOT NULL,
	"original_balance" numeric(18, 8) NOT NULL,
	"usd_rate" numeric(28, 10) NOT NULL,
	"rate_source" text NOT NULL,
	"usd_credit" numeric(18, 2) NOT NULL,
	"debit_transaction_id" text NOT NULL,
	"credit_transaction_id" text NOT NULL,
	CONSTRAINT "balance_migration_items_currency_check" CHECK ("balance_migration_items"."currency" in ('USDT', 'EUR', 'GBP')),
	CONSTRAINT "balance_migration_items_original_balance_check" CHECK ("balance_migration_items"."original_balance" > 0),
	CONSTRAINT "balance_migration_items_usd_rate_check" CHECK ("balance_migration_items"."usd_rate" > 0),
	CONSTRAINT "balance_migration_items_usd_credit_check" CHECK ("balance_migration_items"."usd_credit" > 0)
);
--> statement-breakpoint
CREATE TABLE "balance_migrations" (
	"id" text PRIMARY KEY NOT NULL,
	"rates" jsonb NOT NULL,
	"scope_user_ids" jsonb,
	"fingerprint" text NOT NULL,
	"wallet_count" integer NOT NULL,
	"usd_total" numeric(18, 2) NOT NULL,
	"executed_by" text NOT NULL,
	"executed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note" text,
	CONSTRAINT "balance_migrations_wallet_count_check" CHECK ("balance_migrations"."wallet_count" > 0),
	CONSTRAINT "balance_migrations_usd_total_check" CHECK ("balance_migrations"."usd_total" >= 0)
);
--> statement-breakpoint
ALTER TABLE "balance_migration_items" ADD CONSTRAINT "balance_migration_items_migration_id_balance_migrations_id_fk" FOREIGN KEY ("migration_id") REFERENCES "public"."balance_migrations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance_migration_items" ADD CONSTRAINT "balance_migration_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance_migration_items" ADD CONSTRAINT "balance_migration_items_source_wallet_id_wallets_id_fk" FOREIGN KEY ("source_wallet_id") REFERENCES "public"."wallets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance_migration_items" ADD CONSTRAINT "balance_migration_items_usd_wallet_id_wallets_id_fk" FOREIGN KEY ("usd_wallet_id") REFERENCES "public"."wallets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance_migration_items" ADD CONSTRAINT "balance_migration_items_debit_transaction_id_transactions_id_fk" FOREIGN KEY ("debit_transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance_migration_items" ADD CONSTRAINT "balance_migration_items_credit_transaction_id_transactions_id_fk" FOREIGN KEY ("credit_transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance_migrations" ADD CONSTRAINT "balance_migrations_executed_by_users_id_fk" FOREIGN KEY ("executed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "balance_migration_items_migration_wallet_idx" ON "balance_migration_items" USING btree ("migration_id","source_wallet_id");--> statement-breakpoint
CREATE INDEX "balance_migration_items_user_id_idx" ON "balance_migration_items" USING btree ("user_id");