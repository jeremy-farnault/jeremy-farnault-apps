import type { ChangelogEntry } from "../types";

export const financerEntries: ChangelogEntry[] = [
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
    id: "financer-unique-names",
    date: "2026-12-14",
    kind: "fixed",
    title: "Two sources with the same name stay apart",
    description:
      "Totals and charts used to add up two income or asset sources that shared a name. Each source now counts on its own, and a new source, account or category can't take a name already in use.",
    apps: ["financer"],
  },
  {
    id: "financer-log-all-or-nothing",
    date: "2026-12-14",
    kind: "fixed",
    title: "Logging income or assets saves every row, or none",
    description:
      "A failed save could keep some rows of a month and lose others, and trying again added the kept ones twice. Now the whole month saves at once or not at all. Each row shows its source's currency instead of a currency picker that was ignored.",
    apps: ["financer"],
  },
  {
    id: "financer-one-home-currency",
    date: "2026-12-14",
    kind: "fixed",
    title: "One home currency everywhere",
    description:
      "Financer had its own home currency, so changing it from the account menu did nothing there. It now uses the same one as every other app, whichever menu you change it from, and Canadian dollars join the list.",
    apps: ["financer"],
  },
  {
    id: "financer-steady-exchange-rates",
    date: "2026-12-12",
    kind: "fixed",
    title: "Currency conversions stay right when the rate service stumbles",
    description:
      "If the exchange-rate service left out a currency or failed, that currency could be counted at a rate of 1 and stay wrong for the month. Financer now keeps the last good rate instead.",
    apps: ["financer"],
  },
  {
    id: "financer-checklist-heading",
    date: "2026-12-12",
    kind: "fixed",
    title: "The monthly checklist tells values from tags",
    description:
      "The Portfolio checklist now says how many values are missing and how many tags are left to refine, so a tagging gap no longer reads as missing values.",
    apps: ["financer"],
  },
  {
    id: "financer-spending-modal-fits",
    date: "2026-12-12",
    kind: "fixed",
    title: "Logging spending stays on screen",
    description:
      "The spending form no longer grows past the bottom of the window as you add rows: the rows scroll and the Save button stays in view. On a phone it opens full screen.",
    apps: ["financer"],
  },
  {
    id: "financer-alphabetical-lists",
    date: "2026-12-10",
    kind: "improved",
    title: "Everything listed A to Z",
    description:
      "Spending categories, income sources, accounts, holdings and the monthly checklist are now listed alphabetically everywhere, charts and legends included, and each keeps its colour.",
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
    id: "financer-aud",
    date: "2026-12-05",
    kind: "improved",
    title: "Australian dollars",
    description:
      "Financer now handles AUD: log spending, income, assets and holdings in Australian dollars, converted at each month's rate like the other currencies.",
    apps: ["financer"],
  },
  {
    id: "financer-checklist-investable-tags",
    date: "2026-12-05",
    kind: "improved",
    title: "A monthly checklist you can actually finish",
    description:
      "The Portfolio checklist now asks for tags only on what you can invest, so a pension you can't steer no longer keeps the month incomplete. It still asks for every value. Assets you can't invest sit in their own collapsed group.",
    apps: ["financer"],
  },
  {
    id: "financer-portfolio-targets",
    date: "2026-12-05",
    kind: "new",
    title: "Set a target mix and split your next contribution",
    description:
      "Pick a conservative, balanced or growth profile and adjust it to your taste. The Portfolio tab shows where each asset class stands against your target, and tells you how to split the money you're about to invest so your portfolio moves toward it, without selling anything.",
    apps: ["financer"],
  },
  {
    id: "financer-portfolio-allocation",
    date: "2026-12-05",
    kind: "new",
    title: "See what your wealth is made of",
    description:
      "A new Portfolio tab breaks your broker accounts into the funds, shares and cash they hold, and shows everything you own by asset class, region and currency, for your whole wealth or just what you can invest. It warns you when too much of your equity sits close to home, and a monthly checklist tells you what's still missing.",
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
    id: "financer-insights-inflation",
    date: "2026-11-29",
    kind: "new",
    title: "Your money after inflation",
    description:
      "Insights shows your net worth and spending in today's money, so you can tell real growth from rising prices.",
    apps: ["financer"],
  },
  {
    id: "financer-insights-money-flow",
    date: "2026-11-28",
    kind: "new",
    title: "Where your money went",
    description:
      "A money-flow chart follows your income from each source into spending categories and savings, over any range.",
    apps: ["financer"],
  },
  {
    id: "financer-insights-currency-exposure",
    date: "2026-11-28",
    kind: "new",
    title: "Your currency exposure",
    description:
      "See your assets split by currency over time, and how much exchange rates moved them each month.",
    apps: ["financer"],
  },
  {
    id: "financer-insights-year-over-year",
    date: "2026-11-28",
    kind: "new",
    title: "This year against last year",
    description:
      "Insights puts each month's spending beside the same month a year earlier, with the change over the months both years have.",
    apps: ["financer"],
  },
  {
    id: "financer-insights-heatmap",
    date: "2026-11-28",
    kind: "new",
    title: "A spending heatmap",
    description:
      "See every spending category month by month in one grid, each shaded against its own range, so seasonal patterns stand out.",
    apps: ["financer"],
  },
  {
    id: "financer-insights-fi-progress",
    date: "2026-11-28",
    kind: "new",
    title: "How far from financial independence",
    description:
      "Insights shows your FI number, the share of it you've reached and roughly how many years are left at today's pace, with the withdrawal rate and return you choose.",
    apps: ["financer"],
  },
  {
    id: "financer-insights-category-trends",
    date: "2026-11-28",
    kind: "new",
    title: "Spot where your spending drifts",
    description:
      "Insights compares each spending category with its own 12-month average and flags the months that ran well above it.",
    apps: ["financer"],
  },
  {
    id: "financer-insights-net-worth",
    date: "2026-11-28",
    kind: "new",
    title: "See what grew your net worth",
    description:
      "Insights now charts your net worth over time, and splits each month's change into what you saved and what markets and exchange rates did.",
    apps: ["financer"],
  },
  {
    id: "financer-insights-savings-runway",
    date: "2026-11-28",
    kind: "new",
    title: "New Insights tab: your savings rate and runway",
    description:
      "See how much of your income you keep each month, with its 12-month average, and how many months the money you can use would last at your usual spending.",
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
