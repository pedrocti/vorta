CREATE TYPE "public"."kyc_status" AS ENUM('NOT_STARTED', 'PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('USER', 'ADMIN', 'SUPER_ADMIN');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('USDT', 'EUR', 'USD', 'GBP');--> statement-breakpoint
CREATE TYPE "public"."transaction_status" AS ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."transaction_type" AS ENUM('DEPOSIT', 'WITHDRAWAL', 'TRANSFER_IN', 'TRANSFER_OUT', 'INVESTMENT', 'ROI_CREDIT', 'GIFT_SENT', 'GIFT_RECEIVED', 'FLIGHT_PURCHASE', 'TICKET_PURCHASE', 'FEE');--> statement-breakpoint
CREATE TYPE "public"."account_purpose" AS ENUM('PERSONAL_INVESTMENT', 'TRADING', 'SAVINGS', 'REMITTANCES', 'BUSINESS', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."employment_status" AS ENUM('EMPLOYED', 'SELF_EMPLOYED', 'STUDENT', 'RETIRED', 'UNEMPLOYED', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."kyc_document_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."kyc_document_type" AS ENUM('ID_FRONT', 'ID_BACK', 'PROOF_OF_ADDRESS', 'SELFIE');--> statement-breakpoint
CREATE TYPE "public"."kyc_profile_status" AS ENUM('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."monthly_volume_band" AS ENUM('UNDER_1K', '1K_TO_10K', '10K_TO_50K', '50K_TO_250K', 'OVER_250K');--> statement-breakpoint
CREATE TYPE "public"."source_of_funds" AS ENUM('SALARY', 'BUSINESS_INCOME', 'INVESTMENTS', 'INHERITANCE', 'GIFT', 'SAVINGS', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."primary_tax_residency" AS ENUM('US', 'UK', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."deposit_session_status" AS ENUM('ACTIVE', 'EXPIRED', 'CONFIRMED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."assistant_message_role" AS ENUM('user', 'assistant');--> statement-breakpoint
CREATE TYPE "public"."withdrawal_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."concierge_author_role" AS ENUM('USER', 'ADMIN', 'SYSTEM');--> statement-breakpoint
CREATE TYPE "public"."concierge_category" AS ENUM('GIFT', 'FLIGHT', 'EVENT', 'BILL_PAYMENT');--> statement-breakpoint
CREATE TYPE "public"."concierge_status" AS ENUM('NEW', 'CLARIFYING', 'QUOTED', 'PAID_HOLDING', 'FULFILLING', 'COMPLETED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."transfer_destination_type" AS ENUM('INTERNAL_USER', 'CRYPTO_WALLET', 'BANK_WIRE', 'ACH', 'SEPA_INTERNATIONAL', 'ONLINE_PAYMENT');--> statement-breakpoint
CREATE TYPE "public"."transfer_status" AS ENUM('NEW', 'REVIEWING', 'QUOTED', 'PAID_HOLDING', 'PROCESSING', 'COMPLETED', 'REJECTED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."card_application_status" AS ENUM('PENDING', 'APPROVED', 'SHIPPED', 'ACTIVE', 'SUSPENDED', 'CLOSED', 'DECLINED', 'EXPIRED');--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"username" text NOT NULL,
	"phone_number" text,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"date_of_birth" text,
	"country" text,
	"address" text,
	"profile_image" text,
	"role" "role" DEFAULT 'USER' NOT NULL,
	"kyc_status" "kyc_status" DEFAULT 'NOT_STARTED' NOT NULL,
	"kyc_tier" integer DEFAULT 0 NOT NULL,
	"two_factor_enabled" boolean DEFAULT false NOT NULL,
	"two_factor_secret" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_suspended" boolean DEFAULT false NOT NULL,
	"suspended_reason" text,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"currency" "currency" NOT NULL,
	"balance" numeric(18, 8) DEFAULT '0' NOT NULL,
	"locked_balance" numeric(18, 8) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"wallet_id" text NOT NULL,
	"type" "transaction_type" NOT NULL,
	"status" "transaction_status" DEFAULT 'PENDING' NOT NULL,
	"amount" numeric(18, 8) NOT NULL,
	"currency" "currency" NOT NULL,
	"balance_before" numeric(18, 8) NOT NULL,
	"balance_after" numeric(18, 8) NOT NULL,
	"reference" text NOT NULL,
	"description" text,
	"metadata" json,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "transactions_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
CREATE TABLE "kyc_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"profile_id" text,
	"document_type" "kyc_document_type" NOT NULL,
	"storage_key" text NOT NULL,
	"original_filename" text NOT NULL,
	"content_type" text NOT NULL,
	"file_size" integer NOT NULL,
	"status" "kyc_document_status" DEFAULT 'PENDING' NOT NULL,
	"reviewed_by" text,
	"review_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "kyc_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"status" "kyc_profile_status" DEFAULT 'DRAFT' NOT NULL,
	"legal_first_name" text,
	"legal_middle_name" text,
	"legal_last_name" text,
	"date_of_birth" text,
	"nationality" text,
	"country_of_residence" text,
	"address_line1" text,
	"address_line2" text,
	"address_city" text,
	"address_state_region" text,
	"address_postcode" text,
	"address_country" text,
	"phone_country_code" text,
	"phone_number" text,
	"occupation" text,
	"employment_status" "employment_status",
	"employer_name" text,
	"source_of_funds" "source_of_funds",
	"source_of_funds_other" text,
	"monthly_volume_band" "monthly_volume_band",
	"account_purpose" "account_purpose",
	"account_purpose_other" text,
	"primary_tax_residency" "primary_tax_residency",
	"tax_id_cipher" text,
	"tax_id_last4" text,
	"additional_tax_residencies" jsonb,
	"is_pep" boolean DEFAULT false,
	"pep_details" text,
	"is_sanctioned" boolean DEFAULT false,
	"sanctioned_details" text,
	"is_beneficial_owner" boolean DEFAULT true,
	"consent_terms_at" timestamp with time zone,
	"consent_privacy_at" timestamp with time zone,
	"consent_kyc_processing_at" timestamp with time zone,
	"consent_rescreening_at" timestamp with time zone,
	"truth_attestation_at" timestamp with time zone,
	"screening_result" text,
	"screening_notes" text,
	"screening_performed_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"review_notes" text,
	"rejection_reason" text,
	"retention_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kyc_profiles_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"admin_id" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"before_state" json,
	"after_state" json,
	"ip_address" text DEFAULT 'unknown' NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_reset_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "password_reset_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "deposit_wallets" (
	"id" text PRIMARY KEY NOT NULL,
	"asset" text NOT NULL,
	"network" text NOT NULL,
	"address" text NOT NULL,
	"label" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"min_deposit" numeric(18, 8) DEFAULT '0' NOT NULL,
	"confirmations_required" integer DEFAULT 1 NOT NULL,
	"withdraw_enabled" boolean DEFAULT true NOT NULL,
	"max_withdraw_per_tx_unverified" numeric(18, 8),
	"max_withdraw_per_tx_verified" numeric(18, 8),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deposit_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"wallet_id" text NOT NULL,
	"asset" text NOT NULL,
	"network" text NOT NULL,
	"address" text NOT NULL,
	"status" "deposit_session_status" DEFAULT 'ACTIVE' NOT NULL,
	"transaction_id" text,
	"user_confirmed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "smtp_settings" (
	"id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
	"host" text NOT NULL,
	"port" integer DEFAULT 465 NOT NULL,
	"secure" boolean DEFAULT true NOT NULL,
	"username" text NOT NULL,
	"password_encrypted" text NOT NULL,
	"from_address" text NOT NULL,
	"from_name" text DEFAULT 'Vorta' NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"last_tested_at" timestamp with time zone,
	"last_test_status" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"title" text,
	"topic" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"role" "assistant_message_role" NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "withdrawals" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"status" "withdrawal_status" DEFAULT 'PENDING' NOT NULL,
	"asset" text NOT NULL,
	"network" text NOT NULL,
	"destination_address" text NOT NULL,
	"amount" numeric(18, 8) NOT NULL,
	"reference" text NOT NULL,
	"transaction_id" text,
	"admin_notes" text,
	"rejection_reason" text,
	"tx_hash" text,
	"processed_at" timestamp with time zone,
	"processed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "concierge_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"request_id" text NOT NULL,
	"author_id" text,
	"author_role" "concierge_author_role" NOT NULL,
	"body" text NOT NULL,
	"attachments" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "concierge_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"category" "concierge_category" NOT NULL,
	"status" "concierge_status" DEFAULT 'NEW' NOT NULL,
	"title" text NOT NULL,
	"details" jsonb NOT NULL,
	"estimated_budget" numeric(18, 8),
	"quoted_amount" numeric(18, 8),
	"quoted_at" timestamp with time zone,
	"quote_notes" text,
	"held_amount" numeric(18, 8),
	"held_at" timestamp with time zone,
	"assigned_admin_id" text,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancellation_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invest_partners" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"logo_url" text,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"cta_label" text DEFAULT 'Learn more' NOT NULL,
	"cta_url" text NOT NULL,
	"display_order" integer DEFAULT 100 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfer_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"source_currency" text NOT NULL,
	"source_amount" numeric(18, 8) NOT NULL,
	"destination_type" "transfer_destination_type" NOT NULL,
	"destination_details" jsonb NOT NULL,
	"status" "transfer_status" DEFAULT 'NEW' NOT NULL,
	"quoted_fee" numeric(18, 8),
	"quoted_total" numeric(18, 8),
	"quoted_at" timestamp with time zone,
	"quote_notes" text,
	"held_amount" numeric(18, 8),
	"held_at" timestamp with time zone,
	"assigned_admin_id" text,
	"processing_started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"fulfillment_reference" text,
	"fulfillment_notes" text,
	"rejected_at" timestamp with time zone,
	"rejection_reason" text,
	"cancelled_at" timestamp with time zone,
	"user_memo" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "card_applications" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"cardholder_name" text NOT NULL,
	"shipping_address" jsonb NOT NULL,
	"pin_preference" text,
	"status" "card_application_status" DEFAULT 'PENDING' NOT NULL,
	"card_brand" text,
	"card_last4" text,
	"card_expiry" text,
	"partner_card_id" text,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"decline_reason" text,
	"reviewer_notes" text,
	"shipped_at" timestamp with time zone,
	"activated_at" timestamp with time zone,
	"suspended_at" timestamp with time zone,
	"suspension_reason" text,
	"closed_at" timestamp with time zone,
	"closure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fee_schedule" (
	"key" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"category" text NOT NULL,
	"percentage_rate" numeric(6, 3) DEFAULT '0' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"description" text,
	"last_updated_by" text,
	"last_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_wallet_id_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."wallets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_documents" ADD CONSTRAINT "kyc_documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_documents" ADD CONSTRAINT "kyc_documents_profile_id_kyc_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."kyc_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_profiles" ADD CONSTRAINT "kyc_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_profiles" ADD CONSTRAINT "kyc_profiles_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deposit_sessions" ADD CONSTRAINT "deposit_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deposit_sessions" ADD CONSTRAINT "deposit_sessions_wallet_id_deposit_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."deposit_wallets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deposit_sessions" ADD CONSTRAINT "deposit_sessions_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_sessions" ADD CONSTRAINT "assistant_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_messages" ADD CONSTRAINT "assistant_messages_session_id_assistant_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."assistant_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_processed_by_users_id_fk" FOREIGN KEY ("processed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concierge_messages" ADD CONSTRAINT "concierge_messages_request_id_concierge_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."concierge_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concierge_messages" ADD CONSTRAINT "concierge_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concierge_requests" ADD CONSTRAINT "concierge_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concierge_requests" ADD CONSTRAINT "concierge_requests_assigned_admin_id_users_id_fk" FOREIGN KEY ("assigned_admin_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_assigned_admin_id_users_id_fk" FOREIGN KEY ("assigned_admin_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_applications" ADD CONSTRAINT "card_applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_applications" ADD CONSTRAINT "card_applications_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wallets_user_currency_idx" ON "wallets" USING btree ("user_id","currency");--> statement-breakpoint
CREATE INDEX "transactions_user_id_idx" ON "transactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "transactions_reference_idx" ON "transactions" USING btree ("reference");--> statement-breakpoint
CREATE INDEX "transactions_created_at_idx" ON "transactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "kyc_documents_user_id_idx" ON "kyc_documents" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "kyc_documents_profile_id_idx" ON "kyc_documents" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "kyc_documents_status_idx" ON "kyc_documents" USING btree ("status");--> statement-breakpoint
CREATE INDEX "kyc_profiles_user_id_idx" ON "kyc_profiles" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "kyc_profiles_status_idx" ON "kyc_profiles" USING btree ("status");--> statement-breakpoint
CREATE INDEX "kyc_profiles_submitted_at_idx" ON "kyc_profiles" USING btree ("submitted_at");--> statement-breakpoint
CREATE INDEX "audit_logs_admin_id_idx" ON "audit_logs" USING btree ("admin_id");--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "deposit_wallets_asset_network_idx" ON "deposit_wallets" USING btree ("asset","network");--> statement-breakpoint
CREATE INDEX "deposit_sessions_user_id_idx" ON "deposit_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "deposit_sessions_status_idx" ON "deposit_sessions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "deposit_sessions_expires_at_idx" ON "deposit_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "assistant_sessions_user_id_idx" ON "assistant_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "assistant_sessions_created_at_idx" ON "assistant_sessions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "assistant_messages_session_id_idx" ON "assistant_messages" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "assistant_messages_created_at_idx" ON "assistant_messages" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "withdrawals_user_id_idx" ON "withdrawals" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "withdrawals_status_idx" ON "withdrawals" USING btree ("status");--> statement-breakpoint
CREATE INDEX "withdrawals_created_at_idx" ON "withdrawals" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "concierge_messages_request_id_idx" ON "concierge_messages" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "concierge_messages_created_at_idx" ON "concierge_messages" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "concierge_requests_user_id_idx" ON "concierge_requests" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "concierge_requests_status_idx" ON "concierge_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "concierge_requests_category_idx" ON "concierge_requests" USING btree ("category");--> statement-breakpoint
CREATE INDEX "concierge_requests_created_at_idx" ON "concierge_requests" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "invest_partners_active_order_idx" ON "invest_partners" USING btree ("is_active","display_order");--> statement-breakpoint
CREATE INDEX "transfer_requests_user_id_idx" ON "transfer_requests" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "transfer_requests_status_idx" ON "transfer_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "transfer_requests_dest_type_idx" ON "transfer_requests" USING btree ("destination_type");--> statement-breakpoint
CREATE INDEX "transfer_requests_created_at_idx" ON "transfer_requests" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "card_applications_user_id_idx" ON "card_applications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "card_applications_status_idx" ON "card_applications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "card_applications_created_at_idx" ON "card_applications" USING btree ("created_at");