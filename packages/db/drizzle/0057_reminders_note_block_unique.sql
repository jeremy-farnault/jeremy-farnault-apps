-- A block had no limit on reminders, so a retried create could duplicate one. Keep the newest
-- per block before the index makes it one.
DELETE FROM "reminders" r
USING "reminders" newer
WHERE r."note_id" = newer."note_id"
  AND r."block_id" = newer."block_id"
  AND (r."created_at", r."id") < (newer."created_at", newer."id");--> statement-breakpoint
CREATE UNIQUE INDEX "reminders_note_block_unique" ON "reminders" USING btree ("note_id","block_id");
