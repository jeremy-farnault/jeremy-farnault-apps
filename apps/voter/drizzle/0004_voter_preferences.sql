CREATE TABLE "voter_preference" (
	"voter_id" text PRIMARY KEY NOT NULL,
	"pool_slug" text,
	"living_only" boolean DEFAULT false NOT NULL
);
