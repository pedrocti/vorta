ALTER TYPE "public"."transaction_type" ADD VALUE IF NOT EXISTS 'SAVINGS_DEPOSIT';--> statement-breakpoint
ALTER TYPE "public"."transaction_type" ADD VALUE IF NOT EXISTS 'SAVINGS_WITHDRAWAL';--> statement-breakpoint
CREATE TABLE "savings_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"plan_id" text NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"amount" numeric(18, 8) NOT NULL,
	"balance_after" numeric(18, 8) NOT NULL,
	"transaction_id" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "savings_entries_type_check" CHECK ("savings_entries"."type" in ('DEPOSIT', 'AUTO_DEPOSIT', 'AUTO_SKIPPED', 'INTEREST', 'WITHDRAWAL', 'PENALTY')),
	CONSTRAINT "savings_entries_amount_check" CHECK ("savings_entries"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "savings_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"balance" numeric(18, 8) DEFAULT '0' NOT NULL,
	"interest_earned" numeric(18, 8) DEFAULT '0' NOT NULL,
	"target_amount" numeric(18, 2),
	"locked_apr" numeric(6, 3),
	"penalty_pct" numeric(6, 3),
	"matures_at" timestamp with time zone,
	"last_accrued_on" date NOT NULL,
	"autosave_active" boolean DEFAULT false NOT NULL,
	"autosave_amount" numeric(18, 2),
	"autosave_frequency" text,
	"autosave_next_at" timestamp with time zone,
	"autosave_ends_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "savings_plans_kind_check" CHECK ("savings_plans"."kind" in ('FLEX', 'LOCK')),
	CONSTRAINT "savings_plans_status_check" CHECK ("savings_plans"."status" in ('ACTIVE', 'MATURED', 'BROKEN', 'CLOSED')),
	CONSTRAINT "savings_plans_balance_check" CHECK ("savings_plans"."balance" >= 0),
	CONSTRAINT "savings_plans_lock_check" CHECK ("savings_plans"."kind" = 'FLEX' or ("savings_plans"."locked_apr" is not null and "savings_plans"."penalty_pct" is not null and "savings_plans"."matures_at" is not null)),
	CONSTRAINT "savings_plans_target_check" CHECK ("savings_plans"."target_amount" is null or "savings_plans"."target_amount" > 0),
	CONSTRAINT "savings_plans_autosave_check" CHECK ("savings_plans"."autosave_active" = false or ("savings_plans"."autosave_amount" > 0 and "savings_plans"."autosave_frequency" in ('DAILY', 'WEEKLY', 'MONTHLY') and "savings_plans"."autosave_next_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "savings_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"flexible_apr" numeric(6, 3) DEFAULT '0' NOT NULL,
	"locked_apr" numeric(6, 3) DEFAULT '0' NOT NULL,
	"early_break_penalty_pct" numeric(6, 3) DEFAULT '0' NOT NULL,
	"min_lock_days" integer DEFAULT 30 NOT NULL,
	"max_lock_days" integer DEFAULT 365 NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "savings_settings_rates_check" CHECK ("savings_settings"."flexible_apr" >= 0 and "savings_settings"."locked_apr" >= 0 and "savings_settings"."flexible_apr" <= 100 and "savings_settings"."locked_apr" <= 100),
	CONSTRAINT "savings_settings_penalty_check" CHECK ("savings_settings"."early_break_penalty_pct" >= 0 and "savings_settings"."early_break_penalty_pct" <= 100),
	CONSTRAINT "savings_settings_lock_days_check" CHECK ("savings_settings"."min_lock_days" >= 1 and "savings_settings"."max_lock_days" >= "savings_settings"."min_lock_days" and "savings_settings"."max_lock_days" <= 3650)
);
--> statement-breakpoint
ALTER TABLE "savings_entries" ADD CONSTRAINT "savings_entries_plan_id_savings_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."savings_plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_entries" ADD CONSTRAINT "savings_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_entries" ADD CONSTRAINT "savings_entries_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_plans" ADD CONSTRAINT "savings_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_settings" ADD CONSTRAINT "savings_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "savings_entries_plan_id_idx" ON "savings_entries" USING btree ("plan_id","created_at");--> statement-breakpoint
CREATE INDEX "savings_plans_user_id_idx" ON "savings_plans" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "savings_plans_status_idx" ON "savings_plans" USING btree ("status");--> statement-breakpoint
CREATE INDEX "savings_plans_autosave_idx" ON "savings_plans" USING btree ("autosave_active","autosave_next_at");