import { ActionError } from "@jf/auth/action";

export type PillTypeInput = {
  name: string | null;
  color: string;
  days: number;
};

export type MedicineInput = {
  name: string;
  cycleStartDate: string;
  daysOff: number;
  types: PillTypeInput[];
};

/** The longest a pill type or a break can last, in days: a sanity bound, not a medical one. */
const MAX_DAYS = 366;

/** True for a real calendar date written YYYY-MM-DD. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isDayCount(value: unknown, min: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= MAX_DAYS;
}

/**
 * Checks a medicine from the form and returns it trimmed, or throws an ActionError naming the
 * problem. A cycle needs at least one pill type, each lasting at least one day.
 */
export function parseMedicineInput(input: MedicineInput): MedicineInput {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) throw new ActionError("Name is required");
  if (!isIsoDate(input.cycleStartDate)) throw new ActionError("Choose a valid start date");
  if (!isDayCount(input.daysOff, 0)) {
    throw new ActionError(`Days off must be a whole number from 0 to ${MAX_DAYS}`);
  }
  if (!Array.isArray(input.types) || input.types.length === 0) {
    throw new ActionError("Add at least one pill type");
  }
  const types = input.types.map((type) => {
    if (!isDayCount(type.days, 1)) {
      throw new ActionError(`Each pill type needs from 1 to ${MAX_DAYS} days`);
    }
    if (typeof type.color !== "string" || !type.color.trim()) {
      throw new ActionError("Each pill type needs a colour");
    }
    return { name: type.name?.trim() || null, color: type.color.trim(), days: type.days };
  });
  return { name, cycleStartDate: input.cycleStartDate, daysOff: input.daysOff, types };
}
