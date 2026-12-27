ALTER TYPE "public"."photo_status" ADD VALUE 'pending';--> statement-breakpoint
ALTER TABLE "photo" ADD COLUMN "original_url" text;--> statement-breakpoint
ALTER TABLE "photo" ADD COLUMN "pending_reason" text;