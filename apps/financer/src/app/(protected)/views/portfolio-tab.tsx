import { PortfolioAccounts } from "@/components/portfolio-accounts";
import { PortfolioAllocation } from "@/components/portfolio-allocation";
import { PortfolioAssets } from "@/components/portfolio-assets";
import { PortfolioChecklist } from "@/components/portfolio-checklist";
import { TagModalProvider } from "@/components/portfolio-tags";
import {
  getHoldingHistory,
  getHomeCurrency,
  getPortfolioAccounts,
  getPortfolioSnapshot,
  getRatesForMonth,
} from "@/lib/queries";
import { holdingLabels, holdingSplits, portfolioAssets } from "@/lib/view-data";
import { requireUserId } from "@jf/auth";
import { buildPortfolio } from "@jf/financer-portfolio";

/** Portfolio › Allocation: the checklist, the allocation, the accounts and the single assets. */
export async function PortfolioTab({ month }: { month: string }) {
  const userId = await requireUserId("financer");
  const homeCurrency = getHomeCurrency(userId);
  // The history only needs the home currency, so it starts without waiting for the rates.
  const history = homeCurrency.then((home) => getHoldingHistory(userId, home));
  const [rates, home] = await Promise.all([getRatesForMonth(month), homeCurrency]);
  // Both read the same sources, holdings, values and flows: cached, so each is one query.
  const [accounts, snapshot, holdingHistory] = await Promise.all([
    getPortfolioAccounts(userId, month, rates, home),
    getPortfolioSnapshot(userId, month, rates, home),
    history,
  ]);
  const portfolio = buildPortfolio(snapshot);
  const splits = holdingSplits(snapshot);
  const labels = holdingLabels(snapshot);
  const assets = portfolioAssets(snapshot);

  return (
    <TagModalProvider>
      <PortfolioChecklist
        items={portfolio.checklist}
        month={month}
        splitsById={{ ...splits, ...Object.fromEntries(assets.map((a) => [a.id, a.splits])) }}
        labelsById={{ ...labels, ...Object.fromEntries(assets.map((a) => [a.id, a.labels])) }}
      />
      <PortfolioAllocation portfolio={portfolio} homeCurrency={home} />
      <PortfolioAccounts
        accounts={accounts}
        month={month}
        homeCurrency={home}
        holdingSplits={splits}
        holdingLabels={labels}
        holdingHistory={holdingHistory}
      />
      <PortfolioAssets assets={assets} month={month} homeCurrency={home} />
    </TagModalProvider>
  );
}
