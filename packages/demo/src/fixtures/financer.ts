import type {
  financerAssetEntries,
  financerAssetSources,
  financerEntries,
  financerIncomeEntries,
  financerIncomeSources,
  financerSpendingCategories,
  financerTargets,
  financerUserSettings,
} from "@jf/db";

import type { IsoDate } from "./dates";
import { seededRandom, stableUuid } from "./determinism";

export interface FinancerFixtures {
  settings: (typeof financerUserSettings.$inferInsert)[];
  /** The Portfolio target: Financer's Balanced profile. */
  targets: (typeof financerTargets.$inferInsert)[];
  spendingCategories: (typeof financerSpendingCategories.$inferInsert)[];
  /**
   * Spending entries: past months already combined (one per category and currency),
   * this month as a handful of entries per category.
   */
  entries: (typeof financerEntries.$inferInsert)[];
  incomeSources: (typeof financerIncomeSources.$inferInsert)[];
  incomeEntries: (typeof financerIncomeEntries.$inferInsert)[];
  assetSources: (typeof financerAssetSources.$inferInsert)[];
  assetEntries: (typeof financerAssetEntries.$inferInsert)[];
}

/**
 * How many months of history, ending with the current one. The overview shows 12; Insights
 * shows all of it, and year over year needs two years.
 */
export const FINANCER_MONTHS = 36;

/** Financer's Balanced target profile, in percent per asset class. */
const BALANCED_TARGET = { equity: 60, bonds: 30, cash: 7, commodities: 3 };

/** A big spending month, this many months back: dental work. */
const BIG_MONTH_AGO = 15;
const BIG_MONTH_EXTRA = 12000;

/** `YYYY-MM`, `back` months before the month of `today`. */
export function monthBefore(today: IsoDate, back: number): string {
  const [year, month] = today.split("-").map(Number) as [number, number];
  const index = year * 12 + (month - 1) - back;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

function money(value: number): string {
  return value.toFixed(2);
}

interface CategorySpec {
  name: string;
  color: string;
  /** Monthly total in SEK, from a 0–1 roll and the calendar month (1–12). */
  monthly: (roll: number, calendarMonth: number) => number;
}

// Colours match Financer's built-in category colours.
const CATEGORIES: CategorySpec[] = [
  { name: "Housing", color: "var(--moss-400)", monthly: () => 9800 },
  { name: "Groceries", color: "var(--green-400)", monthly: (r) => 3200 + r * 1100 },
  {
    name: "Restaurant",
    color: "var(--yellow-400)",
    monthly: (r, m) => 900 + r * 900 + (m === 12 ? 900 : 0),
  },
  { name: "Transport", color: "var(--taupe-400)", monthly: (r) => 550 + r * 600 },
  { name: "Entertainment", color: "var(--purple-400)", monthly: (r) => 300 + r * 650 },
  { name: "Health", color: "var(--teal-400)", monthly: (r) => 250 + r * 450 },
  { name: "Everyday", color: "var(--blue-400)", monthly: (r) => 500 + r * 700 },
  {
    name: "Presents & Hobbies",
    color: "var(--magenta-400)",
    monthly: (r, m) => (m === 12 ? 2800 : 250) + r * 900,
  },
];

/** The summer holiday month: part of the spending happens in euros. */
const HOLIDAY_MONTH = 7;

export function buildFinancerFixtures({
  userId,
  today,
}: {
  userId: string;
  today: IsoDate;
}): FinancerFixtures {
  const id = (key: string) => stableUuid(userId, `financer:${key}`);
  const random = seededRandom(`${userId}:financer`);
  const months = Array.from({ length: FINANCER_MONTHS }, (_, i) =>
    monthBefore(today, FINANCER_MONTHS - 1 - i)
  );
  const current = months[months.length - 1] as string;

  const fixtures: FinancerFixtures = {
    settings: [{ id: id("settings"), userId, homeCurrency: "SEK", targetProfile: "balanced" }],
    // Financer's Balanced profile (equity / bonds / cash / commodities), so visitors see the
    // target section and can try the next-contribution calculator.
    targets: Object.entries(BALANCED_TARGET).map(([assetClass, percent]) => ({
      id: id(`target:${assetClass}`),
      userId,
      assetClass,
      percent: String(percent),
    })),
    spendingCategories: CATEGORIES.map((category) => ({
      id: id(`category:${category.name}`),
      userId,
      name: category.name,
      color: category.color,
    })),
    entries: [],
    incomeSources: [],
    incomeEntries: [],
    assetSources: [],
    assetEntries: [],
  };

  // Spending: past months as one entry per category (as Combine leaves them); this month
  // as a handful of entries per category.
  months.forEach((month, monthIndex) => {
    const calendarMonth = Number(month.slice(5));
    const monthsAgo = FINANCER_MONTHS - 1 - monthIndex;
    for (const category of CATEGORIES) {
      const total =
        category.monthly(random(), calendarMonth) +
        (monthsAgo === BIG_MONTH_AGO && category.name === "Health" ? BIG_MONTH_EXTRA : 0);
      const inEuros =
        calendarMonth === HOLIDAY_MONTH && ["Restaurant", "Transport"].includes(category.name);
      const currency = inEuros ? "EUR" : "SEK";
      // Roughly 11 SEK to the euro, so the converted total stays in the same range.
      const value = inEuros ? total / 11 : total;

      if (month !== current) {
        // Same id as the summary these months used to be, so a reseed after the
        // summaries migration produces exactly the rows it made.
        fixtures.entries.push({
          id: id(`summary:${month}:${category.name}`),
          userId,
          category: category.name,
          value: money(value),
          month,
          currency,
        });
        continue;
      }

      const parts = category.name === "Housing" ? 1 : 2 + Math.floor(random() * 3);
      const weights = Array.from({ length: parts }, () => 0.5 + random());
      const weightSum = weights.reduce((sum, w) => sum + w, 0);
      weights.forEach((weight, index) => {
        fixtures.entries.push({
          id: id(`entry:${category.name}:${index}`),
          userId,
          category: category.name,
          value: money((value * weight) / weightSum),
          month,
          currency,
        });
      });
    }
  });

  // Income: a salary with raises two years and six months ago, and some freelance work paid
  // in euros.
  const salary = { id: id("income:salary"), name: "Salary" };
  const freelance = { id: id("income:freelance"), name: "Freelance" };
  fixtures.incomeSources.push(
    { ...salary, userId, currency: "SEK", color: "var(--purple-400)" },
    { ...freelance, userId, currency: "EUR", color: "var(--teal-400)" }
  );
  months.forEach((month, index) => {
    const monthsAgo = FINANCER_MONTHS - 1 - index;
    fixtures.incomeEntries.push({
      id: id(`income:salary:${month}`),
      userId,
      sourceId: salary.id,
      value: money(monthsAgo >= 24 ? 39500 : monthsAgo >= 6 ? 42000 : 44500),
      month,
    });
    if (random() < 0.5) {
      fixtures.incomeEntries.push({
        id: id(`income:freelance:${month}`),
        userId,
        sourceId: freelance.id,
        value: money(300 + Math.round(random() * 6) * 100),
        month,
      });
    }
  });

  // Assets: one value per source per month, growing with some noise.
  const assets = [
    {
      key: "nordnet",
      name: "Nordnet",
      currency: "SEK",
      color: "var(--blue-400)",
      start: 120000,
      growth: 0.009,
      noise: 0.03,
      add: 3000,
    },
    {
      key: "savings",
      name: "Savings account",
      currency: "SEK",
      color: "var(--green-400)",
      start: 34000,
      growth: 0.002,
      noise: 0,
      add: 1600,
    },
    {
      key: "sharesies",
      name: "Sharesies",
      currency: "NZD",
      color: "var(--teal-400)",
      start: 10200,
      growth: 0.007,
      noise: 0.04,
      add: 0,
    },
    {
      key: "pension",
      name: "Pension",
      currency: "SEK",
      color: "var(--moss-400)",
      start: 165000,
      growth: 0.006,
      noise: 0.015,
      add: 1800,
      // Locked until retirement: left out of runway.
      locked: true,
    },
  ];
  for (const asset of assets) {
    const sourceId = id(`asset:${asset.key}`);
    fixtures.assetSources.push({
      id: sourceId,
      userId,
      name: asset.name,
      currency: asset.currency,
      color: asset.color,
      locked: "locked" in asset ? asset.locked : false,
    });
    let value = asset.start;
    for (const month of months) {
      value = value * (1 + asset.growth + (random() - 0.5) * asset.noise) + asset.add;
      fixtures.assetEntries.push({
        id: id(`asset:${asset.key}:${month}`),
        userId,
        sourceId,
        value: money(value),
        month,
      });
    }
  }

  return fixtures;
}
