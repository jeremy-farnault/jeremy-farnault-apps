-- Search used to index the raw editor JSON with English stemming, and dropped accented
-- words. The app now writes `search_text` (title and body as plain text, accents stripped,
-- lower-cased) and `search_vector` indexes it, declared in the schema so the next `db:generate` keeps it.
DROP INDEX IF EXISTS "notes_search_vector_idx";--> statement-breakpoint
ALTER TABLE "notes" DROP COLUMN IF EXISTS "search_vector";--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "search_text" text;--> statement-breakpoint
-- Backfill, best effort: the text nodes of editor JSON, or a plain-text body as it is. The
-- next save of each note rewrites it the app's way.
CREATE FUNCTION "pg_temp"."note_body_text"(body text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  IF body IS NULL OR left(ltrim(body), 1) <> '{' THEN
    RETURN coalesce(body, '');
  END IF;
  RETURN coalesce(
    (SELECT string_agg(t #>> '{}', ' ') FROM jsonb_path_query(body::jsonb, 'strict $.**.text') AS t),
    ''
  );
EXCEPTION WHEN others THEN
  RETURN body;
END;
$$;--> statement-breakpoint
UPDATE "notes" SET "search_text" = lower(regexp_replace(
  normalize(coalesce(title, '') || ' ' || pg_temp.note_body_text(body), NFD),
  '[̀-ͯ]', '', 'g'
));--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', coalesce(search_text, ''))) STORED;--> statement-breakpoint
CREATE INDEX "notes_search_vector_idx" ON "notes" USING gin ("search_vector");
