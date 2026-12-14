import { AssetSourcesList } from "@/components/asset-sources-list";
import { AssetsChart } from "@/components/assets-chart";
import { AssetsCta } from "@/components/assets-cta";
import { AssetsList } from "@/components/assets-list";
import { CombineButton } from "@/components/combine-button";
import {
  getAssetEntriesForMonth,
  getAssetSources,
  getAssetsForMonth,
  getHomeCurrency,
  getRatesForMonth,
} from "@/lib/queries";
import { convertAssetRows, sourceCombinePreview } from "@/lib/view-data";
import { requireUserId } from "@jf/auth";

/** Month › Assets: what's owned and owed at the month, its sources and the Log button. */
export async function AssetsTab({ month }: { month: string }) {
  const userId = await requireUserId("financer");
  const [data, sources, homeCurrency, rates, entries] = await Promise.all([
    getAssetsForMonth(userId, month),
    getAssetSources(userId),
    getHomeCurrency(userId),
    getRatesForMonth(month),
    getAssetEntriesForMonth(userId, month),
  ]);

  return (
    <>
      <AssetsChart
        data={convertAssetRows(
          data.filter((row) => row.kind !== "debt"),
          rates,
          homeCurrency
        )}
        sources={sources}
      />
      <AssetSourcesList sources={sources} month={month} entries={entries} />
      <AssetsList data={data} homeCurrency={homeCurrency} rates={rates} />
      <CombineButton kind="assets" month={month} groups={sourceCombinePreview(entries, sources)} />
      <AssetsCta viewedMonth={month} sources={sources} />
    </>
  );
}
