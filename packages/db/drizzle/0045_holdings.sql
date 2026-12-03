CREATE TABLE "financer_holding_values" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"holding_id" uuid NOT NULL,
	"month" text NOT NULL,
	"value" numeric(12, 2) NOT NULL,
	"quantity" numeric(18, 6),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "financer_holding_values_holding_id_month_unique" UNIQUE("holding_id","month")
);
--> statement-breakpoint
CREATE TABLE "financer_holdings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"account_id" uuid NOT NULL,
	"name" text NOT NULL,
	"currency" text NOT NULL,
	"ticker" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "financer_holdings_account_id_name_currency_unique" UNIQUE("account_id","name","currency")
);
--> statement-breakpoint
ALTER TABLE "financer_holding_values" ADD CONSTRAINT "financer_holding_values_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financer_holding_values" ADD CONSTRAINT "financer_holding_values_holding_id_financer_holdings_id_fk" FOREIGN KEY ("holding_id") REFERENCES "public"."financer_holdings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financer_holdings" ADD CONSTRAINT "financer_holdings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financer_holdings" ADD CONSTRAINT "financer_holdings_account_id_financer_asset_sources_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."financer_asset_sources"("id") ON DELETE cascade ON UPDATE no action;