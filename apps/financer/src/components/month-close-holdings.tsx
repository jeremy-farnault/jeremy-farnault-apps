"use client";

import type { PortfolioAccount } from "@/lib/queries";
import type { Splits } from "@jf/financer-portfolio";
import { Button } from "@jf/ui";
import { CaretRightIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { PortfolioAccounts } from "./portfolio-accounts";
import { FlowField } from "./portfolio-flow";
import { TagModalProvider } from "./portfolio-tags";

/**
 * The wizard's holdings step: the accounts still missing holding values or a net flow, as
 * on the Portfolio tab (values save as they're entered, "Start from <month>" copies last
 * month's holdings), with last month's values as placeholders. Single-value investable
 * assets missing their flow get the flow field alone. Filled accounts fold under Done (N).
 */
export function MonthCloseHoldings({
  month,
  homeCurrency,
  missingAccounts,
  doneAccounts,
  flowSources,
  holdingSplits,
  holdingLabels,
  lastMonthValues,
  nextHref,
}: {
  month: string;
  homeCurrency: string;
  missingAccounts: PortfolioAccount[];
  doneAccounts: PortfolioAccount[];
  /** Single-value investable assets with no net flow this month. */
  flowSources: { id: string; name: string; currency: string }[];
  holdingSplits: Record<string, Splits>;
  holdingLabels: Record<string, string[]>;
  lastMonthValues: Record<string, number>;
  nextHref: string;
}) {
  const router = useRouter();
  const accountProps = {
    month,
    homeCurrency,
    holdingSplits,
    holdingLabels,
    holdingHistory: {},
    lastMonthValues,
  };
  const nothingMissing = missingAccounts.length === 0 && flowSources.length === 0;

  return (
    <TagModalProvider>
      {nothingMissing ? (
        <p className="text-sm text-(--text-secondary)">
          Every account has its holding values and flow this month.
        </p>
      ) : (
        <>
          {missingAccounts.length > 0 && (
            <PortfolioAccounts accounts={missingAccounts} {...accountProps} />
          )}
          {flowSources.length > 0 && (
            <ul className="flex flex-col gap-2">
              {flowSources.map((source) => (
                <li
                  key={source.id}
                  className="flex flex-col gap-2 rounded-[12px] bg-(--surface-100) surface-blur p-3"
                >
                  <span className="text-sm font-medium text-(--text)">{source.name}</span>
                  <FlowField
                    sourceId={source.id}
                    name={source.name}
                    currency={source.currency}
                    month={month}
                    flow={null}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {doneAccounts.length > 0 && (
        <details className="group rounded-[16px] bg-(--surface-150) px-4 py-3">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm text-(--text-secondary)">
            <CaretRightIcon size={14} className="transition-transform group-open:rotate-90" />
            Done ({doneAccounts.length})
          </summary>
          <div className="mt-3">
            <PortfolioAccounts accounts={doneAccounts} {...accountProps} />
          </div>
        </details>
      )}

      {/* Values save as they're entered, so Next only moves on. */}
      <div className="flex items-center justify-end">
        <Button onClick={() => router.push(nextHref)}>Next</Button>
      </div>
    </TagModalProvider>
  );
}
