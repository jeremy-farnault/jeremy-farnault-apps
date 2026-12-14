import { PastFlowsTable } from "@/components/past-flows-table";
import { PerformanceView } from "@/components/performance-view";
import type { InsightsRange } from "@/lib/insights";
import { buildPerformance, pastFlowsTable } from "@/lib/performance";
import { getPerformanceInput } from "@/lib/queries";
import { requireUserId } from "@jf/auth";

/** Portfolio › Performance: returns over the range, and the past flows. */
export async function PerformanceTab({
  month,
  range,
  thisMonth,
}: {
  month: string;
  range: InsightsRange;
  thisMonth: string;
}) {
  const userId = await requireUserId("financer");
  const input = await getPerformanceInput(userId, range, thisMonth, month);
  const pastFlows = pastFlowsTable(input);

  return (
    <>
      <PerformanceView
        performance={buildPerformance(input)}
        month={month}
        range={range}
        homeCurrency={input.homeCurrency}
      />
      {pastFlows && <PastFlowsTable table={pastFlows} />}
    </>
  );
}
