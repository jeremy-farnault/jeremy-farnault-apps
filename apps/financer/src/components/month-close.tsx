import {
  MONTH_CLOSE_STEPS,
  type MonthClose,
  type MonthCloseStep,
  type MonthCloseStepId,
  STEP_TITLES,
  firstIncompleteStep,
} from "@/lib/month-close";
import { cn } from "@jf/ui";
import { addMonths, formatMonth } from "@jf/ui/dates";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CircleDashedIcon,
} from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { ReactNode } from "react";

/** The URL of a step, of the step after it, or of the start screen (`step` null). */
export function monthCloseHref(
  month: string,
  step: MonthCloseStepId | null,
  which: "here" | "next" = "here"
): string {
  if (!step) return `/month/${month}`;
  if (which === "here") return `/month/${month}?step=${step}`;
  const next = MONTH_CLOSE_STEPS[MONTH_CLOSE_STEPS.indexOf(step) + 1];
  // After the last step, every sitting ends on the report.
  return next ? `/month/${month}?step=${next}` : monthReportHref(month);
}

/** The URL of the month's report. */
export function monthReportHref(month: string): string {
  return `/month/${month}?step=report`;
}

/** What the start screen says about a step. */
function statusText(step: MonthCloseStep, spendingRows: number): string {
  if (step.id === "spending") {
    return spendingRows === 0
      ? "Nothing logged yet"
      : `${spendingRows} ${spendingRows === 1 ? "row" : "rows"} logged`;
  }
  if (step.status === "done") return "Done";
  const n = step.missing.length;
  return step.id === "tags" ? `${n} to fix` : `${n} missing`;
}

const MONTH_ARROW =
  "flex h-9 w-9 items-center justify-center rounded-[10px] bg-(--surface-150) text-(--text-secondary) transition-colors hover:bg-(--surface-200)";

/** The start screen: the month's steps and where each stands, with Continue. */
export function MonthCloseStart({ close }: { close: MonthClose }) {
  const next = firstIncompleteStep(close);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-24">
      <Link
        href="/"
        className="flex items-center gap-1.5 self-start text-sm text-(--text-secondary) transition-colors hover:text-(--text)"
      >
        <ArrowLeftIcon size={16} /> Financer
      </Link>

      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-(--text)">Close {formatMonth(close.month)}</h1>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={monthCloseHref(addMonths(close.month, -1), null)}
            aria-label="Previous month"
            className={MONTH_ARROW}
          >
            <ArrowLeftIcon size={16} />
          </Link>
          <Link
            href={monthCloseHref(addMonths(close.month, 1), null)}
            aria-label="Next month"
            className={MONTH_ARROW}
          >
            <ArrowRightIcon size={16} />
          </Link>
        </div>
      </header>

      <ol className="flex flex-col gap-2">
        {close.steps.map((step) => (
          <li key={step.id}>
            <Link
              href={monthCloseHref(close.month, step.id)}
              className="flex items-center gap-3 rounded-[16px] bg-(--surface-150) px-4 py-3 transition-colors hover:bg-(--surface-200)"
            >
              {step.status === "done" ? (
                <CheckCircleIcon size={20} weight="fill" className="shrink-0 text-(--green-400)" />
              ) : (
                <CircleDashedIcon size={20} className="shrink-0 text-(--text-muted)" />
              )}
              <span className="flex-1 text-sm font-medium text-(--text)">
                {STEP_TITLES[step.id]}
              </span>
              <span
                className={cn(
                  "text-sm",
                  step.status === "done" ? "text-(--text-secondary)" : "text-(--text)"
                )}
              >
                {statusText(step, close.spending.rows)}
              </span>
            </Link>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
        <Link
          href={monthReportHref(close.month)}
          className="text-sm text-(--text-secondary) hover:text-(--text)"
        >
          See the report
        </Link>
        {next ? (
          <Link
            href={monthCloseHref(close.month, next)}
            className="rounded-[12px] bg-(--text)/90 px-4 py-2.5 text-sm font-medium text-(--text-inverse) transition-colors hover:bg-(--text)"
          >
            Continue: {STEP_TITLES[next]}
          </Link>
        ) : (
          <p className="text-sm text-(--text-secondary)">
            Nothing missing for {formatMonth(close.month)}.
          </p>
        )}
      </div>
    </main>
  );
}

/** One step's page: where it sits in the wizard, its title, and the step's own content. */
export function MonthCloseStepFrame({
  month,
  step,
  children,
}: {
  month: string;
  step: MonthCloseStepId;
  children: ReactNode;
}) {
  const index = MONTH_CLOSE_STEPS.indexOf(step);
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-24">
      <Link
        href={monthCloseHref(month, null)}
        className="flex items-center gap-1.5 self-start text-sm text-(--text-secondary) transition-colors hover:text-(--text)"
      >
        <ArrowLeftIcon size={16} /> {formatMonth(month)}
      </Link>
      <header className="flex flex-col gap-1">
        <p className="text-xs text-(--text-muted)">
          Step {index + 1} of {MONTH_CLOSE_STEPS.length}
        </p>
        <h1 className="text-2xl font-semibold text-(--text)">{STEP_TITLES[step]}</h1>
      </header>
      {children}
    </main>
  );
}
