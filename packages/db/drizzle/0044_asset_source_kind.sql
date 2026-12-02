-- Every existing source is something owned: the default makes them all "asset".
ALTER TABLE "financer_asset_sources" ADD COLUMN "kind" text DEFAULT 'asset' NOT NULL;