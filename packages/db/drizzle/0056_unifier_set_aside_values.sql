CREATE TABLE "unifier_set_aside_values" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"label" text NOT NULL,
	"value" text NOT NULL,
	"from_arc_name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "unifier_set_aside_values" ADD CONSTRAINT "unifier_set_aside_values_person_id_unifier_persons_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."unifier_persons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unifier_set_aside_values" ADD CONSTRAINT "unifier_set_aside_values_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "unifier_set_aside_values_person_id_idx" ON "unifier_set_aside_values" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "unifier_set_aside_values_user_id_idx" ON "unifier_set_aside_values" USING btree ("user_id");