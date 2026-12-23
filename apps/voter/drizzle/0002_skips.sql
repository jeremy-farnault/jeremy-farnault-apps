CREATE TABLE "skip" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"voter_id" text NOT NULL,
	"pool_id" uuid NOT NULL,
	"left_id" uuid NOT NULL,
	"right_id" uuid NOT NULL,
	"left_photo_id" uuid,
	"right_photo_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "vote_voter_id_idx";--> statement-breakpoint
ALTER TABLE "skip" ADD CONSTRAINT "skip_pool_id_pool_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pool"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skip" ADD CONSTRAINT "skip_left_id_person_id_fk" FOREIGN KEY ("left_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skip" ADD CONSTRAINT "skip_right_id_person_id_fk" FOREIGN KEY ("right_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skip" ADD CONSTRAINT "skip_left_photo_id_photo_id_fk" FOREIGN KEY ("left_photo_id") REFERENCES "public"."photo"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skip" ADD CONSTRAINT "skip_right_photo_id_photo_id_fk" FOREIGN KEY ("right_photo_id") REFERENCES "public"."photo"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "skip_voter_id_pool_id_idx" ON "skip" USING btree ("voter_id","pool_id");--> statement-breakpoint
CREATE INDEX "vote_voter_id_pool_id_idx" ON "vote" USING btree ("voter_id","pool_id");