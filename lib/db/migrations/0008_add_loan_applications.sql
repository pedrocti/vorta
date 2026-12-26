CREATE TABLE "loan_applications" (
	"id" text PRIMARY KEY NOT NULL,
	"reference" text NOT NULL,
	"user_id" text NOT NULL,
	"loan_type" text NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"term_months" integer NOT NULL,
	"purpose" text NOT NULL,
	"employment_status" text,
	"monthly_income_band" text,
	"business_name" text,
	"business_registration" text,
	"business_years" text,
	"monthly_revenue_band" text,
	"contact_phone" text,
	"preferred_contact" text DEFAULT 'EMAIL' NOT NULL,
	"status" text DEFAULT 'SUBMITTED' NOT NULL,
	"user_note" text,
	"admin_note" text,
	"terms_accepted_at" timestamp with time zone NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "loan_applications_type_check" CHECK ("loan_applications"."loan_type" in ('PERSONAL', 'BUSINESS')),
	CONSTRAINT "loan_applications_status_check" CHECK ("loan_applications"."status" in ('SUBMITTED', 'IN_REVIEW', 'CONTACTED', 'APPROVED', 'DECLINED', 'WITHDRAWN')),
	CONSTRAINT "loan_applications_contact_check" CHECK ("loan_applications"."preferred_contact" in ('EMAIL', 'PHONE', 'WHATSAPP')),
	CONSTRAINT "loan_applications_amount_check" CHECK ("loan_applications"."amount" > 0),
	CONSTRAINT "loan_applications_term_check" CHECK ("loan_applications"."term_months" between 1 and 120),
	CONSTRAINT "loan_applications_business_check" CHECK ("loan_applications"."loan_type" <> 'BUSINESS' or "loan_applications"."business_name" is not null)
);
--> statement-breakpoint
ALTER TABLE "loan_applications" ADD CONSTRAINT "loan_applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_applications" ADD CONSTRAINT "loan_applications_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "loan_applications_reference_idx" ON "loan_applications" USING btree ("reference");--> statement-breakpoint
CREATE INDEX "loan_applications_user_id_idx" ON "loan_applications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "loan_applications_status_idx" ON "loan_applications" USING btree ("status","created_at");