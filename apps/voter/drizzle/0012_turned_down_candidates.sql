CREATE TABLE "turned_down_candidate" (
	"person_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "turned_down_candidate_person_id_source_source_id_pk" PRIMARY KEY("person_id","source","source_id")
);
--> statement-breakpoint
ALTER TABLE "turned_down_candidate" ADD CONSTRAINT "turned_down_candidate_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;