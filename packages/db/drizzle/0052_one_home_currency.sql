-- Financer's home currency becomes the fleet-wide one (user_settings). Copy each user's
-- Financer value across first, unless their shared setting changed more recently, and only
-- when it's a supported currency.
INSERT INTO "user_settings" ("user_id", "home_currency", "updated_at")
SELECT "user_id", "home_currency", "updated_at"
FROM "financer_user_settings"
WHERE "home_currency" IN ('USD', 'EUR', 'GBP', 'SEK', 'NZD', 'JPY', 'CAD', 'AUD')
ON CONFLICT ("user_id") DO UPDATE
SET "home_currency" = EXCLUDED."home_currency", "updated_at" = EXCLUDED."updated_at"
WHERE "user_settings"."updated_at" < EXCLUDED."updated_at";--> statement-breakpoint
ALTER TABLE "financer_user_settings" DROP COLUMN "home_currency";
