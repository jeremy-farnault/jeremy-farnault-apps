CREATE TABLE "financer_splits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"holding_id" uuid,
	"source_id" uuid,
	"dimension" text NOT NULL,
	"bucket" text NOT NULL,
	"percent" numeric(6, 3) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "financer_splits_holding_bucket_unique" UNIQUE("holding_id","dimension","bucket"),
	CONSTRAINT "financer_splits_source_bucket_unique" UNIQUE("source_id","dimension","bucket"),
	CONSTRAINT "financer_splits_one_owner_check" CHECK (("financer_splits"."holding_id" IS NULL) <> ("financer_splits"."source_id" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "financer_splits" ADD CONSTRAINT "financer_splits_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financer_splits" ADD CONSTRAINT "financer_splits_holding_id_financer_holdings_id_fk" FOREIGN KEY ("holding_id") REFERENCES "public"."financer_holdings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financer_splits" ADD CONSTRAINT "financer_splits_source_id_financer_asset_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."financer_asset_sources"("id") ON DELETE cascade ON UPDATE no action;