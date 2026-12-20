import { getMonthToClose } from "@/lib/month-close-data";
import { requireUserId } from "@jf/auth";
import { getTimeZone } from "@jf/auth/settings";
import { currentMonth, formatMonth } from "@jf/ui/dates";
import { CalendarCheckIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

/** "Nov" from "2026-11", read in UTC so no time zone shifts it to the month before. */
function shortMonth(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
}

/**
 * The header's "Close <month>" button: shown while one of the months before this one is
 * incomplete, opening the Month Wizard on the oldest. Rendered in a Suspense boundary, so
 * working out the months never holds up the page.
 */
export async function CloseMonthButton() {
  const userId = await requireUserId("financer");
  const month = await getMonthToClose(userId, currentMonth(await getTimeZone()));
  if (!month) return null;

  return (
    <Link
      href={`/month/${month}`}
      aria-label={`Close ${formatMonth(month)}`}
      className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-(--surface-150) px-3 text-xs font-semibold text-(--text-secondary) hover:bg-(--surface-200) hover:text-(--text)"
    >
      <CalendarCheckIcon size={16} />
      <span className="sm:hidden">Close {shortMonth(month)}</span>
      <span className="hidden sm:inline">Close {formatMonth(month)}</span>
    </Link>
  );
}
