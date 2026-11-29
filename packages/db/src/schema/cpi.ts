import { numeric, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

// ─── Consumer price indices ───────────────────────────────────────────────────

// One price-index value per currency per month (`YYYY-MM`), for Financer's inflation-adjusted
// charts. Each currency's series comes from one source on one base, so only ratios within a
// currency mean anything. Quarterly series are stored on each of their three months.
export const monthCpi = pgTable(
  "month_cpi",
  {
    currency: text("currency").notNull(),
    month: text("month").notNull(),
    value: numeric("value", { precision: 12, scale: 4 }).notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.currency, t.month] })]
);
