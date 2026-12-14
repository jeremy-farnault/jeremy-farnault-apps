import { ActionError } from "@jf/auth/action";

// Postgres' unique_violation. Drizzle wraps the driver's error, so the code can sit on a cause.
const UNIQUE_VIOLATION = "23505";

export function isUniqueViolation(err: unknown): boolean {
  let current = err;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth++) {
    if ((current as { code?: unknown }).code === UNIQUE_VIOLATION) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

// Runs a write that sets a source's or category's name, and turns the database's
// case-insensitive uniqueness refusal into a message the form can show.
export async function withUniqueName<T>(name: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (err) {
    if (isUniqueViolation(err)) throw new ActionError(`“${name}” already exists`);
    throw err;
  }
}
