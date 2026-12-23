import type { Trend } from "@/service";
import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from "@phosphor-icons/react/dist/ssr";

/** A position's move since about a week ago. */
export function TrendBadge({ trend }: { trend: Trend }) {
  switch (trend.kind) {
    case "new":
      return <span className="text-xs font-medium text-(--primary)">New</span>;
    case "same":
      return <MinusIcon aria-label="No change" className="text-(--text-subtle)" size={16} />;
    case "up":
      return (
        <span className="flex items-center gap-0.5 text-xs text-(--green-600)">
          <ArrowUpIcon aria-hidden size={14} weight="bold" />
          {trend.by}
        </span>
      );
    case "down":
      return (
        <span className="flex items-center gap-0.5 text-xs text-(--red-600)">
          <ArrowDownIcon aria-hidden size={14} weight="bold" />
          {trend.by}
        </span>
      );
  }
}
