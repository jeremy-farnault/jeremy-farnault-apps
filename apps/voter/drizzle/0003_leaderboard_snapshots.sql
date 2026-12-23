CREATE TABLE "leaderboard_snapshot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pool_id" uuid NOT NULL,
	"taken_at" timestamp NOT NULL,
	"positions" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leaderboard_snapshot" ADD CONSTRAINT "leaderboard_snapshot_pool_id_pool_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pool"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leaderboard_snapshot_pool_id_taken_at_idx" ON "leaderboard_snapshot" USING btree ("pool_id","taken_at");