CREATE TABLE "shared_top" (
	"id" text PRIMARY KEY NOT NULL,
	"pool_id" uuid NOT NULL,
	"person_ids" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shared_top" ADD CONSTRAINT "shared_top_pool_id_pool_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pool"("id") ON DELETE cascade ON UPDATE no action;