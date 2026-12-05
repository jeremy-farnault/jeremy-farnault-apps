ALTER TABLE "financer_asset_sources" ADD COLUMN "investable" boolean DEFAULT true NOT NULL;--> statement-breakpoint
-- A debt is never investable.
UPDATE "financer_asset_sources" SET "investable" = false WHERE "kind" = 'debt';
