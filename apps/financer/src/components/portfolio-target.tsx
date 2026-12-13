"use client";

import { setTarget } from "@/lib/actions";
import { ASSET_CLASS_COLORS } from "@/lib/constants";
import {
  type TargetClass,
  type TargetComparison,
  type TargetState,
  splitContribution,
} from "@/lib/portfolio";
import {
  ASSET_CLASSES,
  ASSET_CLASS_LABELS,
  type AssetClass,
  TARGET_PROFILES,
  TARGET_PROFILE_LABELS,
  TARGET_PROFILE_PERCENTS,
  type TargetProfile,
} from "@/lib/portfolio-lists";
import { unwrap } from "@jf/auth/action";
import { ActionModal, Button, TextInput, cn } from "@jf/ui";
import { WarningIcon } from "@phosphor-icons/react";
import { useId, useState, useTransition } from "react";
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
        await unwrap(setTarget({ profile, percents: TARGET_PROFILE_PERCENTS[profile] }));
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
  const [editing, setEditing] = useState(false);
  const profile = TARGET_PROFILE_LABELS[comparison.profile];
  return (
    <>
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 text-sm font-medium text-(--text)">
          Target{" "}
          <span className="text-(--text-secondary)">
            · {comparison.custom ? `Custom (from ${profile})` : profile}
          </span>
        </h2>
        <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
          Edit target
        </Button>
      </div>
      {editing && (
        <TargetEditor
          profile={comparison.profile}
          percents={comparison.percents}
          onClose={() => setEditing(false)}
        />
      )}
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
      <Calculator comparison={comparison} homeCurrency={homeCurrency} />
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

type Draft = { profile: TargetProfile; percents: Record<AssetClass, string> };

function draftOf(profile: TargetProfile, percents: Partial<Record<AssetClass, number>>): Draft {
  return {
    profile,
    percents: Object.fromEntries(ASSET_CLASSES.map((c) => [c, String(percents[c] ?? 0)])) as Record<
      AssetClass,
      string
    >,
  };
}

/** A typed percent as a number; null when it isn't one between 0 and 100. */
function parsePercent(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  const value = trimmed === "" ? 0 : Number(trimmed);
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

/**
 * Edits the target: a profile picker on top (picking one fills the fields, which is also the
 * reset), then each asset class's percent and the live total. Saves only at exactly 100%.
 */
function TargetEditor({
  profile,
  percents,
  onClose,
}: {
  profile: TargetProfile;
  percents: Partial<Record<AssetClass, number>>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => draftOf(profile, percents));
  const [isPending, startTransition] = useTransition();

  const parsed = ASSET_CLASSES.map((c) => [c, parsePercent(draft.percents[c])] as const);
  const valid = parsed.every(([, value]) => value !== null);
  const total = parsed.reduce((sum, [, value]) => sum + (value ?? 0), 0);
  const complete = valid && Math.abs(total - 100) < 0.001;

  function save() {
    if (!complete) return;
    startTransition(async () => {
      try {
        await unwrap(
          setTarget({
            profile: draft.profile,
            percents: Object.fromEntries(parsed.map(([c, value]) => [c, value ?? 0])),
          })
        );
        toast.success("Target saved");
        onClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <ActionModal
      isOpen
      onClose={onClose}
      size="small"
      title="Edit target"
      content={
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-(--text-muted)">Start from a profile</span>
            <div className="flex gap-1 rounded-[12px] bg-(--surface-150) p-1">
              {TARGET_PROFILES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDraft(draftOf(p, TARGET_PROFILE_PERCENTS[p]))}
                  aria-pressed={draft.profile === p}
                  className={cn(
                    "h-8 flex-1 rounded-[10px] px-2 text-xs font-medium transition-colors",
                    draft.profile === p
                      ? "bg-(--primary) text-(--text-on-strong-hue)"
                      : "text-(--text-secondary) hover:bg-(--surface-200)"
                  )}
                >
                  {TARGET_PROFILE_LABELS[p]}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {ASSET_CLASSES.map((assetClass) => {
              const id = `target-${assetClass}`;
              return (
                <div key={assetClass} className="flex items-center gap-3 text-sm">
                  <label htmlFor={id} className="min-w-0 flex-1 text-(--text)">
                    {ASSET_CLASS_LABELS[assetClass]}
                  </label>
                  <TextInput
                    id={id}
                    value={draft.percents[assetClass]}
                    onChange={(value) =>
                      setDraft({ ...draft, percents: { ...draft.percents, [assetClass]: value } })
                    }
                    className={cn(
                      "w-20 text-right",
                      parsePercent(draft.percents[assetClass]) === null && "border-red-500"
                    )}
                  />
                  <span className="w-3 text-(--text-muted)">%</span>
                </div>
              );
            })}
          </div>
          <p
            className={cn(
              "text-sm font-medium",
              complete ? "text-(--text-secondary)" : "text-red-500"
            )}
          >
            Total {valid ? `${Number(total.toFixed(3))}%` : "—"}
            {valid && !complete && " · must be 100%"}
            {!valid && " · each class must be between 0 and 100"}
          </p>
        </div>
      }
      primaryButton={{ label: "Save", loading: isPending, disabled: !complete, onClick: save }}
      secondaryButton={{ label: "Cancel", onClick: onClose }}
      closeOnBackdropClick={!isPending}
      closeOnEscapeKeyDown={!isPending}
    />
  );
}

/**
 * The next contribution: an amount in the home currency (never stored), split across asset
 * classes as it's typed, buying only.
 */
function Calculator({
  comparison,
  homeCurrency,
}: {
  comparison: TargetComparison;
  homeCurrency: string;
}) {
  const [text, setText] = useState("");
  const inputId = useId();
  // Spaces as thousands separators, a comma as the decimal point, as elsewhere in Financer.
  const trimmed = text.replace(/\s/g, "").replace(",", ".");
  const amount = trimmed === "" ? null : Number(trimmed);
  const valid = amount !== null && Number.isFinite(amount) && Math.round(amount) > 0;
  const split = amount !== null && valid ? splitContribution(comparison, amount) : null;

  return (
    <div className="flex flex-col gap-3 border-t border-(--border) pt-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={inputId} className="text-sm font-medium text-(--text)">
          Next contribution
        </label>
        <span className="text-xs text-(--text-muted)">
          How to split new money to move toward your target, without selling.
        </span>
      </div>
      <div className="flex items-center gap-2 text-sm text-(--text-secondary)">
        <span>{homeCurrency}</span>
        <TextInput id={inputId} value={text} onChange={setText} className="w-32" />
      </div>
      {amount !== null && !valid && (
        <p className="text-xs text-red-500">Enter an amount above 0.</p>
      )}
      {split && (
        <>
          <ul className="flex flex-col gap-1.5">
            {split.lines.map((line) => (
              <li key={line.assetClass} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span
                  className="h-2 w-2 shrink-0 self-center rounded-full"
                  style={{ backgroundColor: ASSET_CLASS_COLORS[line.assetClass] }}
                />
                <span className="font-medium text-(--text)">
                  {ASSET_CLASS_LABELS[line.assetClass]}
                </span>
                <span className="text-(--text)">
                  · {homeCurrency} {formatAmount(line.amount)}
                </span>
                <span className="text-(--text-secondary)">
                  → {formatShare(line.after)} (target {formatShare(line.target)})
                </span>
              </li>
            ))}
          </ul>
          {split.short && (
            <p className="text-sm text-(--text-secondary)">
              Reaching your target without selling needs {homeCurrency}{" "}
              {formatAmount(split.short.needed)}: about {split.short.contributions} contributions of{" "}
              {homeCurrency} {formatAmount(Math.round(amount ?? 0))}.
            </p>
          )}
        </>
      )}
    </div>
  );
}
