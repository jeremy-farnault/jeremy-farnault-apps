import type { ChangelogEntry } from "../types";

export const financerEntries: ChangelogEntry[] = [
  {
    id: "financer-spending-ranked",
    date: "2026-12-22",
    kind: "improved",
    title: "See at a glance where the month's money went",
    description:
      "The spending pie is now one list ranked by amount: each category with its total, its share of the month and a bar, under the month's total. Open a category to see and edit its entries, or to rename it.",
    apps: ["financer"],
  },
  {
    id: "financer-month-wizard",
    date: "2026-12-20",
    kind: "new",
    title: "Close a month step by step",
    description:
      "A guided month-end: spending, income, assets and debts, holdings and tags in order, with last month's values to copy, ending on a report of the month and anything still missing. Come back later and it shows only what's left, so a second person can add their part without going through yours.",
    apps: ["financer"],
  },
  {
    id: "financer-free-labels",
    date: "2026-12-16",
    kind: "new",
    title: "Group your wealth with your own labels",
    description:
      'Label holdings and assets your way, like "kids" or "emergency", from their tags. The Portfolio tab totals each label, so you see at a glance how big each group is, without changing the allocation.',
    apps: ["financer"],
  },
  {
    id: "financer-debt-trend-lines",
    date: "2026-12-16",
    kind: "improved",
    title: "Follow a loan month by month",
    description:
      "Trends › Assets now draws each debt as its own line, showing what you still owe, so you can watch it shrink as you pay it down.",
    apps: ["financer"],
  },
  {
    id: "financer-gbx-pence",
    date: "2026-12-16",
    kind: "improved",
    title: "Type London share values in pence",
    description:
      "London shares are quoted in pence. A holding in pounds now takes the value as your broker shows it, like 33020p, and saves it as £330.20, showing the pounds as you type.",
    apps: ["financer"],
  },
  {
    id: "financer-december-fixes",
    date: "2026-12-14",
    kind: "fixed",
    title: "Steadier saving, sturdier numbers",
    description:
      "Logging a month of income or assets saves every row or none. Two sources with the same name no longer add up together. A missing exchange rate no longer counts as 1. Financer follows the home currency you set in any app. The spending form stays on screen. The Portfolio checklist tells missing values from tags still to refine.",
    apps: ["financer"],
  },
  {
    id: "financer-aud-and-a-to-z",
    date: "2026-12-10",
    kind: "improved",
    title: "Australian dollars, and everything A to Z",
    description:
      "Log anything in Australian dollars, converted at each month's rate, and find categories, sources, accounts and holdings listed alphabetically everywhere, charts included.",
    apps: ["financer"],
  },
  {
    id: "financer-returns-performance",
    date: "2026-12-09",
    kind: "new",
    title: "See how your investments really performed",
    description:
      "Log the money you put in or take out of each account every month, and Financer shows each account's return and your whole portfolio's, with your own contributions taken out. Charts show how much of your wealth is growth, how much a currency moved your returns, how far you sit below your last peak, how bumpy each account is for what it gives, and how your mix of asset classes shifts over time. A table fills a year of past flows in one sitting, and the app is now grouped into three areas: Month, Trends and Portfolio.",
    apps: ["financer"],
  },
  {
    id: "financer-portfolio",
    date: "2026-12-05",
    kind: "new",
    title: "A Portfolio tab: what you own, and where it should go",
    description:
      "Break your broker accounts into the funds, shares and cash they hold, and see everything by asset class, region and currency, for your whole wealth or just what you can invest. It warns when too much of your equity sits close to home, a monthly checklist says what's still missing, and a target mix tells you how to split your next contribution without selling anything.",
    apps: ["financer"],
  },
  {
    id: "financer-debts-net-worth",
    date: "2026-12-02",
    kind: "new",
    title: "Track debts and see your real net worth",
    description:
      "Log a mortgage or a loan next to your assets. Savings, Overview and Insights now show your net worth with what you owe taken out, and Aider's answers about your assets do too.",
    apps: ["financer", "aider"],
  },
  {
    id: "financer-insights",
    date: "2026-11-29",
    kind: "new",
    title: "A new Insights tab: nine ways to read your money",
    description:
      "Insights charts how much of your income you keep and how long your money would last, what grew your net worth, which spending categories drift above their average, how close you are to financial independence, a month-by-month spending heatmap, this year against last, your currency exposure, where your income flows, and all of it in today's money after inflation.",
    apps: ["financer"],
  },
  {
    id: "financer-faster-spending-input",
    date: "2026-11-24",
    kind: "new",
    title: "Log a month of spending in one go",
    description:
      "Type an amount and the start of a category, press Enter, and the next line is ready. Totals per category help you check against your bank, and every row is saved at once.",
    apps: ["financer"],
  },
  {
    id: "financer-monthly-exchange-rates",
    date: "2026-11-23",
    kind: "improved",
    title: "Past months keep their own exchange rates",
    description:
      "A past month's spending, income and assets are converted at that month's rate, so old totals no longer move with today's rates.",
    apps: ["financer"],
  },
  {
    id: "financer-combine-entries",
    date: "2026-11-22",
    kind: "new",
    title: "Combine a month's entries",
    description:
      "One tap merges a month's spending, income or assets into a single line per category and currency, so a busy month stays readable.",
    apps: ["financer"],
  },
  {
    id: "financer-home-currency",
    date: "2026-10-24",
    kind: "improved",
    title: "One home currency for every app",
    description: "Set your home currency once, and the apps that convert money use it.",
    apps: ["financer", "scanner"],
  },
  {
    id: "financer-charts-per-line",
    date: "2026-08-08",
    kind: "new",
    title: "A chart for every source",
    description:
      "Spending by category, and income and assets by source, each with its own chart over the months.",
    apps: ["financer"],
  },
  {
    id: "financer-custom-categories",
    date: "2026-06-16",
    kind: "new",
    title: "Your own spending categories",
    description: "Add spending categories of your own beside the built-in ones.",
    apps: ["financer"],
  },
  {
    id: "financer-income-assets",
    date: "2026-05-31",
    kind: "new",
    title: "Income, and savings as assets",
    description:
      "Track income alongside spending, and follow your savings as assets, month by month.",
    apps: ["financer"],
  },
  {
    id: "financer-overview",
    date: "2026-05-25",
    kind: "improved",
    title: "Every chart on one page",
    description:
      "The overview shows all its charts at once instead of behind tabs, and logging many lines at once scrolls properly.",
    apps: ["financer"],
  },
  {
    id: "financer-launch",
    date: "2026-05-17",
    kind: "new",
    title: "Financer is live",
    description:
      "Track your spending, month by month, in several currencies, with charts that show where it goes.",
    apps: ["financer"],
  },
];
