"use client";

import type { ChecklistItem, Splits } from "@jf/financer-portfolio";
import { Button } from "@jf/ui";
import { useRouter } from "next/navigation";
import { PortfolioChecklist } from "./portfolio-checklist";
import { TagModalProvider } from "./portfolio-tags";

/**
 * The wizard's tags step: only the Portfolio checklist's tag items (untagged, splits not at
 * 100%, region left global), each opening the tag modal. A fix saves and drops off the list.
 */
export function MonthCloseTags({
  month,
  items,
  splitsById,
  labelsById,
  nextHref,
}: {
  month: string;
  items: ChecklistItem[];
  splitsById: Record<string, Splits>;
  labelsById: Record<string, string[]>;
  nextHref: string;
}) {
  const router = useRouter();
  return (
    <TagModalProvider>
      <PortfolioChecklist
        items={items}
        month={month}
        splitsById={splitsById}
        labelsById={labelsById}
        title={`${items.length} ${items.length === 1 ? "tag" : "tags"} to fix`}
      />
      {/* Tags save from the modal, so Next only moves on. */}
      <div className="flex items-center justify-end">
        <Button onClick={() => router.push(nextHref)}>Next</Button>
      </div>
    </TagModalProvider>
  );
}
