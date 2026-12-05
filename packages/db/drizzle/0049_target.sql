CREATE TABLE "financer_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"asset_class" text NOT NULL,
	"percent" numeric(6, 3) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "financer_targets_user_id_asset_class_unique" UNIQUE("user_id","asset_class")
);
--> statement-breakpoint
ALTER TABLE "financer_user_settings" ADD COLUMN "target_profile" text;--> statement-breakpoint
ALTER TABLE "financer_targets" ADD CONSTRAINT "financer_targets_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;