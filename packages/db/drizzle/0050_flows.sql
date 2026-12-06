CREATE TABLE "financer_flows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"source_id" uuid NOT NULL,
	"month" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "financer_flows_source_id_month_unique" UNIQUE("source_id","month")
);
--> statement-breakpoint
ALTER TABLE "financer_flows" ADD CONSTRAINT "financer_flows_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financer_flows" ADD CONSTRAINT "financer_flows_source_id_financer_asset_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."financer_asset_sources"("id") ON DELETE cascade ON UPDATE no action;