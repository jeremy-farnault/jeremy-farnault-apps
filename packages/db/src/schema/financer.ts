import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

// ─── Financer ─────────────────────────────────────────────────────────────────

export const financerEntries = pgTable(
  "financer_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    value: numeric("value", { precision: 12, scale: 2 }).notNull(),
    month: text("month").notNull(),
    currency: text("currency").notNull().default("USD"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [index("financer_entries_user_id_month_idx").on(table.userId, table.month)]
);

export const financerSummaries = pgTable(
  "financer_summaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    value: numeric("value", { precision: 12, scale: 2 }).notNull(),
    month: text("month").notNull(),
    currency: text("currency").notNull().default("USD"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("financer_summaries_user_id_month_idx").on(table.userId, table.month)]
);

export const financerAssetSources = pgTable(
  "financer_asset_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    currency: text("currency").notNull(),
    color: text("color"),
    // What the source is: "asset" (owned, one value), "holdings" (an account whose value is the
    // sum of its holdings, written through to its entries) or "debt" (owed). A debt's entries are
    // stored negative, so a sum over sources is net worth. The list lives in Financer's code.
    kind: text("kind").notNull().default("asset"),
    // Locked until retirement (a pension): left out of runway, kept in net worth and FI.
    // Never set on a debt.
    locked: boolean("locked").notNull().default(false),
    // Counts in the Portfolio tab's investable picture (what can be steered): land and a home
    // aren't. Starts true, so a forgotten flag shows rather than hides. Never set on a debt.
    investable: boolean("investable").notNull().default(true),
    // Free labels ("kids", "emergency") to group single-value assets your way: lower case,
    // shown as totals on the Portfolio tab, never used in the allocation maths.
    labels: text("labels").array().notNull().default(sql`'{}'::text[]`),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("financer_asset_sources_user_id_idx").on(table.userId),
    // Totals and charts are labelled by name, so two items can't share one (in any case).
    uniqueIndex("financer_asset_sources_user_id_name_idx").on(
      table.userId,
      sql`lower(${table.name})`
    ),
  ]
);

export const financerAssetEntries = pgTable(
  "financer_asset_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => financerAssetSources.id, { onDelete: "cascade" }),
    value: numeric("value", { precision: 12, scale: 2 }).notNull(),
    month: text("month").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("financer_asset_entries_user_id_month_idx").on(table.userId, table.month),
    index("financer_asset_entries_source_id_idx").on(table.sourceId),
  ]
);

// The net money that crossed an investable source's edge in one month, in the source's
// currency: deposits and contributions positive, withdrawals and paid-out dividends negative.
// A row with 0 is a recorded zero; no row means the flow is missing, so that month has no return.
// Only owned, investable sources get one (Financer's actions enforce it).
export const financerFlows = pgTable(
  "financer_flows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => financerAssetSources.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.sourceId, table.month),
    index("financer_flows_user_id_month_idx").on(table.userId, table.month),
  ]
);

// What an account with holdings holds: a fund, a share, or cash in one currency.
export const financerHoldings = pgTable(
  "financer_holdings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // The account: an asset source of kind "holdings".
    accountId: uuid("account_id")
      .notNull()
      .references(() => financerAssetSources.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    currency: text("currency").notNull(),
    // A ticker or ISIN, so a future import can recognise it.
    ticker: text("ticker"),
    // Free labels, as on single-value assets.
    labels: text("labels").array().notNull().default(sql`'{}'::text[]`),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.accountId, table.name, table.currency),
    index("financer_holdings_user_id_idx").on(table.userId),
  ]
);

// One holding's market value for one month, in the holding's currency. No row for a month
// means the holding doesn't count that month.
export const financerHoldingValues = pgTable(
  "financer_holding_values",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    holdingId: uuid("holding_id")
      .notNull()
      .references(() => financerHoldings.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    value: numeric("value", { precision: 12, scale: 2 }).notNull(),
    quantity: numeric("quantity", { precision: 18, scale: 6 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.holdingId, table.month),
    index("financer_holding_values_user_id_month_idx").on(table.userId, table.month),
  ]
);

// How a holding or a single-value source (exactly one of the two) splits across one dimension
// ("assetClass" or "region"): one row per bucket with its percent. A plain tag is one row at
// 100. The bucket lists live in Financer's code. Debts and accounts with holdings have none.
export const financerSplits = pgTable(
  "financer_splits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    holdingId: uuid("holding_id").references(() => financerHoldings.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").references(() => financerAssetSources.id, {
      onDelete: "cascade",
    }),
    dimension: text("dimension").notNull(),
    bucket: text("bucket").notNull(),
    percent: numeric("percent", { precision: 6, scale: 3 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    check(
      "financer_splits_one_owner_check",
      sql`(${table.holdingId} IS NULL) <> (${table.sourceId} IS NULL)`
    ),
    unique("financer_splits_holding_bucket_unique").on(
      table.holdingId,
      table.dimension,
      table.bucket
    ),
    unique("financer_splits_source_bucket_unique").on(
      table.sourceId,
      table.dimension,
      table.bucket
    ),
    index("financer_splits_user_id_idx").on(table.userId),
  ]
);

// The user's target mix for the Portfolio tab: one row per asset class with its percent of the
// investable picture. A class without a row is 0. Together they add up to 100. The class list
// lives in Financer's code; the profile it started from is on the user settings.
export const financerTargets = pgTable(
  "financer_targets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    assetClass: text("asset_class").notNull(),
    percent: numeric("percent", { precision: 6, scale: 3 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [unique().on(table.userId, table.assetClass)]
);

export const financerIncomeSources = pgTable(
  "financer_income_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    currency: text("currency").notNull(),
    color: text("color"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("financer_income_sources_user_id_idx").on(table.userId),
    // Totals and charts are labelled by name, so two items can't share one (in any case).
    uniqueIndex("financer_income_sources_user_id_name_idx").on(
      table.userId,
      sql`lower(${table.name})`
    ),
  ]
);

export const financerIncomeEntries = pgTable(
  "financer_income_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => financerIncomeSources.id, { onDelete: "cascade" }),
    value: numeric("value", { precision: 12, scale: 2 }).notNull(),
    month: text("month").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("financer_income_entries_user_id_month_idx").on(table.userId, table.month),
    index("financer_income_entries_source_id_idx").on(table.sourceId),
  ]
);

export const financerIncomeSummaries = pgTable(
  "financer_income_summaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    value: numeric("value", { precision: 12, scale: 2 }).notNull(),
    month: text("month").notNull(),
    currency: text("currency").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("financer_income_summaries_user_id_month_idx").on(table.userId, table.month)]
);

export const financerAssetSummaries = pgTable(
  "financer_asset_summaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    value: numeric("value", { precision: 12, scale: 2 }).notNull(),
    month: text("month").notNull(),
    currency: text("currency").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("financer_asset_summaries_user_id_month_idx").on(table.userId, table.month)]
);

export const financerSpendingCategories = pgTable(
  "financer_spending_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("financer_spending_categories_user_id_idx").on(table.userId),
    // Totals and charts are labelled by name, so two items can't share one (in any case).
    uniqueIndex("financer_spending_categories_user_id_name_idx").on(
      table.userId,
      sql`lower(${table.name})`
    ),
  ]
);

export const financerUserSettings = pgTable("financer_user_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  // Insights' FI assumptions, as fractions: the yearly withdrawal rate (0.04 is the 4% rule)
  // and the expected real (after inflation) yearly return.
  fiWithdrawalRate: numeric("fi_withdrawal_rate", { precision: 6, scale: 4 })
    .notNull()
    .default("0.04"),
  fiRealReturn: numeric("fi_real_return", { precision: 6, scale: 4 }).notNull().default("0.05"),
  // The Portfolio tab's home-bias threshold, as a fraction: the Nordic share of investable
  // equity above which it warns.
  homeBiasThreshold: numeric("home_bias_threshold", { precision: 5, scale: 4 })
    .notNull()
    .default("0.30"),
  // The profile the Portfolio target started from ("conservative", "balanced", "growth");
  // null until the user picks one, which means no target.
  targetProfile: text("target_profile"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
