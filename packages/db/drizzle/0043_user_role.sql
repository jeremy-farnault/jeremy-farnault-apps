ALTER TABLE "user" ADD COLUMN "role" text DEFAULT 'basic' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "accessRequestedAt" timestamp;--> statement-breakpoint
-- Everyone with an account before roles existed was let in already (the demo account too):
-- they start approved, so nothing they use locks overnight. New sign-ups get the default, basic.
-- The admin is set by hand after this runs: UPDATE "user" SET "role" = 'admin' WHERE "email" = '…';
UPDATE "user" SET "role" = 'approved';
