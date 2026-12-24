ALTER TYPE "public"."transaction_type" ADD VALUE IF NOT EXISTS 'REFUND';--> statement-breakpoint
ALTER TYPE "public"."transaction_type" ADD VALUE IF NOT EXISTS 'BILL_PAYMENT';--> statement-breakpoint
ALTER TYPE "public"."transaction_type" ADD VALUE IF NOT EXISTS 'CONVERSION';