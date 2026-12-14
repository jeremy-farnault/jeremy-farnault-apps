import { CombineButton } from "@/components/combine-button";
import { IncomeChart } from "@/components/income-chart";
import { IncomeCta } from "@/components/income-cta";
import { IncomeList } from "@/components/income-list";
import { IncomeSourcesList } from "@/components/income-sources-list";
import {
  getHomeCurrency,
  getIncomeEntriesForMonth,
  getIncomeForMonth,
  getIncomeSources,
  getRatesForMonth,
} from "@/lib/queries";
import { convertIncomeRows, sourceCombinePreview } from "@/lib/view-data";
import { requireUserId } from "@jf/auth";

/** Month › Income: the month's income by source, its sources and the Log button. */
export async function IncomeTab({ month }: { month: string }) {
  const userId = await requireUserId("financer");
  const [data, sources, homeCurrency, rates, entries] = await Promise.all([
    getIncomeForMonth(userId, month),
    getIncomeSources(userId),
    getHomeCurrency(userId),
    getRatesForMonth(month),
    getIncomeEntriesForMonth(userId, month),
  ]);

  return (
    <>
      <IncomeChart data={convertIncomeRows(data, rates, homeCurrency)} sources={sources} />
      <IncomeSourcesList sources={sources} month={month} entries={entries} />
      <IncomeList data={data} homeCurrency={homeCurrency} rates={rates} />
      <CombineButton kind="income" month={month} groups={sourceCombinePreview(entries, sources)} />
      <IncomeCta viewedMonth={month} sources={sources} />
    </>
  );
}
