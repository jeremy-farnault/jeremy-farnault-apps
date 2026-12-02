import type { AssetRow } from "@/lib/queries";

function formatAmount(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function Rows({ rows, owed }: { rows: AssetRow[]; owed?: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {rows.map(({ sourceId, name, currency, total }) => (
        <li
          key={sourceId ?? name}
          className="flex items-center justify-between rounded-[12px] bg-(--surface-100) surface-blur px-4 py-3"
        >
          <span className="text-sm font-medium text-(--text)">{name}</span>
          <span className="text-sm font-semibold text-(--text)">
            {currency} {formatAmount(Math.abs(total))}
            {owed && <span className="font-normal text-(--text-muted)"> owed</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function TotalLine({
  label,
  amount,
  currency,
}: { label: string; amount: number; currency: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-(--text-muted)">{label}</span>
      <span className="font-semibold text-(--text)">
        ≈ {currency} {formatAmount(amount)}
      </span>
    </div>
  );
}

export function AssetsList({
  data,
  homeCurrency,
  rates,
}: {
  data: AssetRow[];
  homeCurrency: string;
  rates: Record<string, number>;
}) {
  if (data.length === 0) {
    return <p className="text-sm text-(--text-muted)">No assets logged for this month.</p>;
  }

  const assets = data.filter((row) => row.kind === "asset");
  const debts = data.filter((row) => row.kind === "debt");

  // Per-currency totals cover what's owned; debts are summed in the home currency below.
  const currencyTotals = new Map<string, number>();
  for (const row of assets) {
    currencyTotals.set(row.currency, (currencyTotals.get(row.currency) ?? 0) + row.total);
  }
  const sortedCurrencies = Array.from(currencyTotals.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  );

  const toHome = (rows: AssetRow[]) =>
    rows.reduce((sum, row) => {
      const rateFrom = rates[row.currency] ?? 1;
      const rateTo = rates[homeCurrency] ?? 1;
      return sum + row.total * (rateTo / rateFrom);
    }, 0);
  const assetsTotal = toHome(assets);
  const debtsTotal = toHome(debts);

  const showGrandTotal = Object.keys(rates).length > 0;

  return (
    <div className="flex flex-col gap-4">
      {assets.length > 0 && <Rows rows={assets} />}
      {debts.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-(--text-secondary)">Debts</h3>
          <Rows rows={debts} owed />
        </div>
      )}

      <div className="flex flex-col gap-1 border-t border-(--border) pt-3">
        {sortedCurrencies.map(([currency, total]) => (
          <div key={currency} className="flex justify-between text-sm">
            <span className="text-(--text-muted)">Total {currency}</span>
            <span className="font-semibold text-(--text)">
              {currency} {formatAmount(total)}
            </span>
          </div>
        ))}
        {showGrandTotal && debts.length === 0 && (
          <div className="flex justify-between pt-2 text-sm font-semibold text-(--text)">
            <span>Total</span>
            <span>
              ≈ {homeCurrency} {formatAmount(assetsTotal)}
            </span>
          </div>
        )}
        {showGrandTotal && debts.length > 0 && (
          <div className="flex flex-col gap-1 pt-2">
            <TotalLine label="Assets" amount={assetsTotal} currency={homeCurrency} />
            <TotalLine label="Debts owed" amount={Math.abs(debtsTotal)} currency={homeCurrency} />
            <div className="flex justify-between text-sm font-semibold text-(--text)">
              <span>Net worth</span>
              <span>
                ≈ {homeCurrency} {formatAmount(assetsTotal + debtsTotal)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
