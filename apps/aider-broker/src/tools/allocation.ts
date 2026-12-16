import { TOOLS } from "@jf/aider-protocol";
import {
  ASSET_CLASS_LABELS,
  type AllocationBucket,
  type AssetClass,
  PORTFOLIO_PICTURES,
  type PortfolioPictureName,
  REGION_LABELS,
  type Region,
  UNTAGGED,
  buildPortfolio,
} from "@jf/financer-portfolio";
import type { RegisteredTool, ToolDefinition } from "../types";
import { getPortfolioSnapshot, latestPortfolioMonth } from "./allocation-query";
import { normalizeToolArguments } from "./args";

export const GET_ALLOCATION_TOOL_NAME = TOOLS.allocation.name;

export const GET_ALLOCATION_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: GET_ALLOCATION_TOOL_NAME,
    description:
      "Get how the user's wealth is allocated (the Financer app's Portfolio tab), in their home " +
      "currency: by asset class (equity, bonds, cash…), by region and by currency, each with its " +
      "share; how much of their investable equity is in the Nordics (home bias) against their " +
      "threshold; totals by their own labels; and, when they set a target mix, how far each " +
      "asset class is from it. `untagged` amounts have no asset class or region yet, so say the " +
      "picture is incomplete when they're large. Use this for questions like 'how much of my " +
      "money is in equity?', 'am I too home-biased?', 'what am I short of against my target?'. " +
      "For what the assets are worth, use get_current_assets instead. Never answer from memory.",
    parameters: {
      type: "object",
      properties: {
        picture: {
          type: "string",
          enum: [...PORTFOLIO_PICTURES],
          description:
            "'total' for everything owned (default), 'investable' for what can be steered (no " +
            "home, no locked pension). Use 'investable' for questions about investing or the target.",
        },
        month: {
          type: "string",
          description:
            "A month as YYYY-MM. Leave it out for the latest month with values, which is usual.",
        },
      },
      required: [],
    },
  },
};

const round = (value: number) => Math.round(value);
const percent = (fraction: number) => Math.round(fraction * 1000) / 10;

function buckets(list: AllocationBucket[], label: (bucket: string) => string) {
  return list
    .filter((b) => b.bucket !== UNTAGGED)
    .map((b) => ({
      name: label(b.bucket),
      value: round(b.amount),
      share_percent: percent(b.share),
    }));
}

function untaggedOf(list: AllocationBucket[]): number {
  return round(list.find((b) => b.bucket === UNTAGGED)?.amount ?? 0);
}

function readArgs(rawArgs: unknown): { picture: PortfolioPictureName; month: string | null } {
  const args = normalizeToolArguments(rawArgs);
  const picture = (PORTFOLIO_PICTURES as readonly string[]).includes(String(args.picture))
    ? (args.picture as PortfolioPictureName)
    : "total";
  const month =
    typeof args.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(args.month)
      ? args.month
      : null;
  return { picture, month };
}

export async function executeGetAllocation(userId: string, rawArgs: unknown): Promise<string> {
  const { picture, month: asked } = readArgs(rawArgs);
  try {
    const month = asked ?? (await latestPortfolioMonth(userId));
    if (!month) return JSON.stringify({ error: "no_portfolio_values" });
    const snapshot = await getPortfolioSnapshot(userId, month);
    const portfolio = buildPortfolio(snapshot);
    const shown = portfolio[picture];
    if (shown.amount === 0) return JSON.stringify({ month, picture, error: "nothing_valued" });

    const target = portfolio.target;
    return JSON.stringify({
      month,
      picture,
      home_currency: snapshot.homeCurrency,
      value: round(shown.amount),
      by_asset_class: buckets(shown.assetClass, (b) => ASSET_CLASS_LABELS[b as AssetClass] ?? b),
      by_region: buckets(shown.region, (b) => REGION_LABELS[b as Region] ?? b),
      by_currency: buckets(shown.currency, (b) => b),
      untagged: {
        asset_class: untaggedOf(shown.assetClass),
        region: untaggedOf(shown.region),
      },
      home_bias: {
        nordic_share_of_investable_equity_percent:
          portfolio.homeBias.share === null ? null : percent(portfolio.homeBias.share),
        threshold_percent: percent(portfolio.homeBias.threshold),
        over_threshold: portfolio.homeBias.over,
      },
      ...(shown.labels.length > 0 && {
        by_label: shown.labels.map((b) => ({
          name: b.bucket,
          value: round(b.amount),
          share_percent: percent(b.share),
        })),
      }),
      // Always against the investable picture, whichever was asked.
      ...(target && {
        target_vs_investable: target.classes.map((c) => ({
          asset_class: ASSET_CLASS_LABELS[c.assetClass],
          target_percent: percent(c.target),
          actual_percent: percent(c.actual),
          state: c.state,
          // Positive: this much more to put in to reach the target; negative: over it.
          gap_amount: round(c.gapAmount),
        })),
      }),
    });
  } catch {
    return JSON.stringify({ error: "lookup_failed" });
  }
}

export const financerAllocationTool: RegisteredTool = {
  definition: GET_ALLOCATION_TOOL,
  execute: executeGetAllocation,
  keywords: [
    "allocation",
    "allocated",
    "equity",
    "equities",
    "stocks",
    "bonds",
    "asset class",
    "region",
    "home bias",
    "home-bias",
    "nordic",
    "diversif",
    "target",
    "short of",
    "rebalanc",
    "invested",
    "investable",
    "portfolio",
    "exposure",
    "label",
  ],
};
