import type { HeatmapRow } from "@/lib/insights";

function monthLabel(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "narrow" });
}

function fullMonth(month: string): string {
  return new Date(`${month}-01`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/** A cell's fill: the category's colour, from faint at its lowest month to full at its highest. */
function cellColor(color: string, intensity: number | null): string {
  if (intensity === null) return "transparent";
  return `color-mix(in oklab, ${color} ${Math.round(12 + intensity * 88)}%, transparent)`;
}

/**
 * Categories × months, each category coloured against its own range so small ones show their
 * patterns too. On phones it scrolls sideways, with the category names kept in view.
 */
export function SpendingHeatmap({
  rows,
  colors,
  currency,
}: {
  rows: HeatmapRow[];
  colors: Record<string, string>;
  currency: string;
}) {
  const months = rows[0]?.cells.map((cell) => cell.month) ?? [];

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-(--text-secondary)">
        Darker is a bigger month for that category, compared with its own range.
      </p>
      <div className="overflow-x-auto">
        <table className="border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-(--surface-150)" />
              {months.map((month) => (
                <th
                  key={month}
                  className="min-w-6 font-normal text-(--text-subtle)"
                  title={fullMonth(month)}
                >
                  {month.endsWith("-01")
                    ? `${monthLabel(month)}’${month.slice(2, 4)}`
                    : monthLabel(month)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const color = colors[row.category] ?? "var(--primary)";
              return (
                <tr key={row.category}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-(--surface-150) pr-2 text-left font-medium whitespace-nowrap text-(--text-secondary)"
                  >
                    {row.category}
                  </th>
                  {row.cells.map((cell) => (
                    <td
                      key={cell.month}
                      className="h-6 min-w-6 rounded-[6px]"
                      style={{ backgroundColor: cellColor(color, cell.intensity) }}
                      title={
                        cell.amount === null
                          ? `${fullMonth(cell.month)}: nothing logged`
                          : `${fullMonth(cell.month)}: ${currency} ${Math.round(cell.amount).toLocaleString("en-US")}`
                      }
                    />
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
