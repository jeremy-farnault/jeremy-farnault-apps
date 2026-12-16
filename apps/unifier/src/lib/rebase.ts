/**
 * What happens to a person's slot values when they change arc. Pure, so the rules are
 * tested without a database; the actions only carry the plan out.
 *
 * Slots are per-arc rows, so the only link between a source slot and a destination slot
 * is the label, compared case-insensitively on its trimmed text. Nothing is ever lost:
 * a value with no slot to go to is set aside, and a set-aside value comes back as soon as
 * the person's arc has a slot with its label.
 */

export type CurrentValue = { valueId: string; label: string; value: string | null };
export type SetAsideValue = { id: string; label: string; createdAt: Date };
export type TargetSlot = { id: string; label: string };

export type RebasePlan = {
  /** Values that keep their content and move onto the destination slot. */
  repoint: { valueId: string; slotId: string }[];
  /** Values with no free destination slot: stored aside with their label. */
  setAside: string[];
  /** Empty values: nothing to keep. */
  drop: string[];
  /** Set-aside values that fill a destination slot no current value took. */
  restore: { setAsideId: string; slotId: string }[];
};

export function normaliseLabel(label: string): string {
  return label.trim().toLowerCase();
}

/** The newest set-aside value with this label, if any. */
export function pickSetAside<T extends SetAsideValue>(
  setAside: readonly T[],
  label: string,
  taken: ReadonlySet<string> = new Set()
): T | undefined {
  const key = normaliseLabel(label);
  let best: T | undefined;
  for (const value of setAside) {
    if (taken.has(value.id) || normaliseLabel(value.label) !== key) continue;
    if (!best || value.createdAt > best.createdAt) best = value;
  }
  return best;
}

export function planRebase(
  current: readonly CurrentValue[],
  setAside: readonly SetAsideValue[],
  targetSlots: readonly TargetSlot[]
): RebasePlan {
  // Slots in template order: the first wins when two labels normalise alike.
  const byLabel = new Map<string, string>();
  for (const slot of targetSlots) {
    const key = normaliseLabel(slot.label);
    if (!byLabel.has(key)) byLabel.set(key, slot.id);
  }

  const plan: RebasePlan = { repoint: [], setAside: [], drop: [], restore: [] };
  const claimed = new Set<string>();

  for (const value of current) {
    if (!value.value?.trim()) {
      plan.drop.push(value.valueId);
      continue;
    }
    const slotId = byLabel.get(normaliseLabel(value.label));
    // Two source labels can normalise onto one destination slot; only the first takes it.
    if (!slotId || claimed.has(slotId)) {
      plan.setAside.push(value.valueId);
      continue;
    }
    claimed.add(slotId);
    plan.repoint.push({ valueId: value.valueId, slotId });
  }

  const restored = new Set<string>();
  for (const slot of targetSlots) {
    if (claimed.has(slot.id)) continue;
    const match = pickSetAside(setAside, slot.label, restored);
    if (!match) continue;
    claimed.add(slot.id);
    restored.add(match.id);
    plan.restore.push({ setAsideId: match.id, slotId: slot.id });
  }

  return plan;
}
