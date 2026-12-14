/**
 * Reading and checking a logged set. Shared by the exercise card (to read what was typed) and
 * the logSet action (which can't trust what it's sent).
 */

/** A positive decimal typed with a dot or a comma ("82,5" or "82.5"); null when it isn't one. */
export function parseDecimal(text: string): number | null {
  const normalized = text.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** A weight as the database stores it: kilograms with at most two decimals. */
export function formatWeight(kg: number): string {
  return String(Math.round(kg * 100) / 100);
}

export type SetData = {
  weight?: string;
  reps?: number;
  durationSeconds?: number;
  distanceMeters?: number;
};

// Sanity bounds that fit the columns (weight is numeric(8, 2)), not training advice.
const MAX_WEIGHT = 999_999;
const MAX_REPS = 10_000;
const MAX_SECONDS = 24 * 60 * 60;
const MAX_METERS = 1_000_000;

function isCount(value: unknown, max: number): boolean {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= max;
}

/** What's wrong with a set's data, or null when it can be stored. */
export function setDataProblem(data: SetData): string | null {
  const { weight, reps, durationSeconds, distanceMeters } = data;
  if (
    weight === undefined &&
    reps === undefined &&
    durationSeconds === undefined &&
    distanceMeters === undefined
  ) {
    return "A set needs a value";
  }
  if (weight !== undefined) {
    if (typeof weight !== "string" || !/^\d{1,6}(\.\d{1,2})?$/.test(weight)) {
      return "Enter a valid weight";
    }
    const kg = Number(weight);
    if (kg <= 0 || kg > MAX_WEIGHT) return "Enter a valid weight";
  }
  if (reps !== undefined && !isCount(reps, MAX_REPS)) return "Enter a valid rep count";
  if (durationSeconds !== undefined && !isCount(durationSeconds, MAX_SECONDS)) {
    return "Enter a valid duration";
  }
  if (distanceMeters !== undefined && !isCount(distanceMeters, MAX_METERS)) {
    return "Enter a valid distance";
  }
  return null;
}
