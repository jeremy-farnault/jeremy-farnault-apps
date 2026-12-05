"use client";

import { setTarget } from "@/lib/actions";
import { ASSET_CLASS_COLORS } from "@/lib/constants";
import type { TargetClass, TargetComparison, TargetState } from "@/lib/portfolio";
import {
  ASSET_CLASSES,
  ASSET_CLASS_LABELS,
  TARGET_PROFILES,
  TARGET_PROFILE_LABELS,
  TARGET_PROFILE_PERCENTS,
  type TargetProfile,
} from "@/lib/portfolio-lists";
import { Button, cn } from "@jf/ui";
import { WarningIcon } from "@phosphor-icons/react";
import { useTransition } from "react";
import { toast } from "sonner";
import { CHECKLIST_ANCHOR } from "./portfolio-checklist";

function formatAmount(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function formatShare(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}

const STATE_LABELS: Record<TargetState, string> = {
  on: "on target",
  under: "under",
  over: "over",
};

const STATE_COLORS: Record<TargetState, string> = {
  on: "text-(--text-secondary)",
  under: "text-(--blue-400)",
  over: "text-(--yellow-400)",
};

/**
 * The investable picture against the user's target: the profiles to start from when there's
 * none, else one row per asset class with its target, actual share and gap.
 */
export function PortfolioTarget({
  comparison,
  homeCurrency,
}: {
  comparison: TargetComparison | null;
  homeCurrency: string;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-[12px] bg-(--surface-100) surface-blur p-3">
      {comparison === null ? (
        <ProfilePicker />
      ) : (
        <Comparison comparison={comparison} homeCurrency={homeCurrency} />
      )}
    </section>
  );
}

/** No target yet: the three profiles with their percents; picking one saves it. */
function ProfilePicker() {
  const [isPending, startTransition] = useTransition();

  function pick(profile: TargetProfile) {
    startTransition(async () => {
      try {
        await setTarget({ profile, percents: TARGET_PROFILE_PERCENTS[profile] });
        toast.success(`Target set to ${TARGET_PROFILE_LABELS[profile]}`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium text-(--text)">Target</h2>
        <p className="text-sm text-(--text-secondary)">
          Pick a starting profile for your investable wealth. You can adjust it afterwards.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {TARGET_PROFILES.map((profile) => (
          <button
            key={profile}
            type="button"
            disabled={isPending}
            onClick={() => pick(profile)}
            className="flex flex-col gap-1.5 rounded-[10px] border border-(--border) p-3 text-left transition-colors hover:border-(--border-strong) disabled:opacity-50"
          >
            <span className="text-sm font-medium text-(--text)">
              {TARGET_PROFILE_LABELS[profile]}
            </span>
            <span className="text-xs text-(--text-secondary)">
              {ASSET_CLASSES.flatMap((assetClass) => {
                const percent = TARGET_PROFILE_PERCENTS[profile][assetClass];
                return percent ? [`${ASSET_CLASS_LABELS[assetClass]} ${percent}`] : [];
              }).join(" · ")}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

function Comparison({
  comparison,
  homeCurrency,
}: {
  comparison: TargetComparison;
  homeCurrency: string;
}) {
  return (
    <>
      <h2 className="text-sm font-medium text-(--text)">
        Target{" "}
        <span className="text-(--text-secondary)">
          · {TARGET_PROFILE_LABELS[comparison.profile]}
        </span>
      </h2>
      {comparison.untagged > 0 && (
        <button
          type="button"
          onClick={() =>
            document
              .getElementById(CHECKLIST_ANCHOR)
              ?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
          className="flex items-center gap-1.5 self-start text-left text-sm text-(--yellow-400) hover:underline"
        >
          <WarningIcon size={16} className="shrink-0" />
          {homeCurrency} {formatAmount(comparison.untagged)} has no asset class and isn't counted.
          See the checklist.
        </button>
      )}
      {comparison.tagged === 0 ? (
        <p className="text-sm text-(--text-muted)">
          Nothing investable is tagged with an asset class this month yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {comparison.classes.map((c) => (
            <ClassRow key={c.assetClass} row={c} homeCurrency={homeCurrency} />
          ))}
        </ul>
      )}
    </>
  );
}

/** One asset class: its name and state, a bar of its actual share with a marker at the target. */
function ClassRow({ row, homeCurrency }: { row: TargetClass; homeCurrency: string }) {
  const points = Math.abs(row.gap * 100).toFixed(1);
  return (
    <li className="flex flex-col gap-1.5 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-medium text-(--text)">{ASSET_CLASS_LABELS[row.assetClass]}</span>
        <span className="text-(--text-secondary)">
          {formatShare(row.actual)} of {formatShare(row.target)}
        </span>
        <span className={cn("ml-auto", STATE_COLORS[row.state])}>
          {row.state === "on"
            ? STATE_LABELS.on
            : `${points} pts ${STATE_LABELS[row.state]} · ${homeCurrency} ${formatAmount(Math.abs(row.gapAmount))}`}
        </span>
      </div>
      <div className="relative h-2 w-full rounded-full bg-(--surface-200)">
        <div
          className="h-full rounded-full"
          style={{
            width: `${Math.min(row.actual, 1) * 100}%`,
            backgroundColor: ASSET_CLASS_COLORS[row.assetClass],
          }}
        />
        <div
          className="absolute -top-1 h-4 w-0.5 rounded-full bg-(--text)"
          style={{ left: `calc(${Math.min(row.target, 1) * 100}% - 1px)` }}
          title={`Target ${formatShare(row.target)}`}
        />
      </div>
    </li>
  );
}
