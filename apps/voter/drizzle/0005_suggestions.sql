ALTER TABLE "person" ADD COLUMN "suggested_by" text;--> statement-breakpoint
ALTER TABLE "person" ADD COLUMN "needs_age_check" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "person" ADD COLUMN "rejection_reason" text;