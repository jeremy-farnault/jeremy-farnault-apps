ALTER TABLE "skip" ADD COLUMN "client_id" text;--> statement-breakpoint
ALTER TABLE "vote" ADD COLUMN "client_id" text;--> statement-breakpoint
ALTER TABLE "skip" ADD CONSTRAINT "skip_client_id_unique" UNIQUE("client_id");--> statement-breakpoint
ALTER TABLE "vote" ADD CONSTRAINT "vote_client_id_unique" UNIQUE("client_id");