-- Names must be unique per user, ignoring case. Clear the duplicates first.
-- Sources: the oldest keeps its name, the others get " (2)", " (3)"… (or a piece of their id
-- when that name is taken too). Entries point at sources by id, so nothing else moves.
WITH ranked AS (
  SELECT id, user_id, name,
    row_number() OVER (PARTITION BY user_id, lower(name) ORDER BY created_at, id) AS n
  FROM financer_asset_sources
)
UPDATE financer_asset_sources s
SET name = CASE
    WHEN EXISTS (
      SELECT 1 FROM financer_asset_sources o
      WHERE o.user_id = r.user_id AND lower(o.name) = lower(r.name || ' (' || r.n || ')')
    ) THEN r.name || ' (' || left(r.id::text, 8) || ')'
    ELSE r.name || ' (' || r.n || ')'
  END,
  updated_at = now()
FROM ranked r
WHERE s.id = r.id AND r.n > 1;--> statement-breakpoint
WITH ranked AS (
  SELECT id, user_id, name,
    row_number() OVER (PARTITION BY user_id, lower(name) ORDER BY created_at, id) AS n
  FROM financer_income_sources
)
UPDATE financer_income_sources s
SET name = CASE
    WHEN EXISTS (
      SELECT 1 FROM financer_income_sources o
      WHERE o.user_id = r.user_id AND lower(o.name) = lower(r.name || ' (' || r.n || ')')
    ) THEN r.name || ' (' || left(r.id::text, 8) || ')'
    ELSE r.name || ' (' || r.n || ')'
  END,
  updated_at = now()
FROM ranked r
WHERE s.id = r.id AND r.n > 1;--> statement-breakpoint
-- Categories: spending entries point at a category by name, so duplicates are merged: the
-- oldest stays, the entries of the others move to its name, and the others are deleted.
CREATE TEMP TABLE financer_category_merge ON COMMIT DROP AS
SELECT c.id, c.user_id, c.name, k.name AS keep_name
FROM (
  SELECT id, user_id, name,
    row_number() OVER (PARTITION BY user_id, lower(name) ORDER BY created_at, id) AS n,
    first_value(id) OVER (PARTITION BY user_id, lower(name) ORDER BY created_at, id) AS keep_id
  FROM financer_spending_categories
) c
JOIN financer_spending_categories k ON k.id = c.keep_id
WHERE c.n > 1;--> statement-breakpoint
UPDATE financer_entries e
SET category = m.keep_name, updated_at = now()
FROM financer_category_merge m
WHERE e.user_id = m.user_id AND e.category = m.name AND m.name <> m.keep_name;--> statement-breakpoint
DELETE FROM financer_spending_categories c
USING financer_category_merge m
WHERE c.id = m.id;--> statement-breakpoint
CREATE UNIQUE INDEX "financer_asset_sources_user_id_name_idx" ON "financer_asset_sources" USING btree ("user_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "financer_income_sources_user_id_name_idx" ON "financer_income_sources" USING btree ("user_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "financer_spending_categories_user_id_name_idx" ON "financer_spending_categories" USING btree ("user_id",lower("name"));
