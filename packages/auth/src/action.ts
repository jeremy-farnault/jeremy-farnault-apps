import { unstable_rethrow } from "next/navigation";

/**
 * The result of a server action wrapped with `action()`. Next.js production builds replace the
 * message of an error thrown by a server action with a generic one, so errors cross the
 * boundary as data instead.
 */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** An error whose message is written for the user: `action()` sends it to the client as is. */
export class ActionError extends Error {
  override name = "ActionError";
}

/** Shown for any error that isn't an `ActionError`, which is logged on the server instead. */
export const GENERIC_ACTION_ERROR = "Something went wrong. Please try again.";

/**
 * Wraps a server action so it returns an `ActionResult` instead of throwing. An `ActionError`
 * keeps its message; anything else is logged and replaced by a generic message. Next's own
 * control-flow errors (`redirect()`, `notFound()`) are rethrown so they still work.
 */
export function action<Args extends unknown[], T>(
  fn: (...args: Args) => Promise<T>
): (...args: Args) => Promise<ActionResult<T>> {
  return async (...args) => {
    try {
      return { ok: true, data: await fn(...args) };
    } catch (err) {
      unstable_rethrow(err);
      if (err instanceof ActionError) return { ok: false, error: err.message };
      console.error(err);
      return { ok: false, error: GENERIC_ACTION_ERROR };
    }
  };
}

/**
 * Turns an action's result back into its data, or throws an `Error` with the action's message.
 * The throw happens in the caller, so `catch (err) { toast.error(err.message) }` shows it.
 */
export async function unwrap<T>(result: ActionResult<T> | Promise<ActionResult<T>>): Promise<T> {
  const settled = await result;
  if (!settled.ok) throw new Error(settled.error);
  return settled.data;
}

/** The message to show for an error caught around `unwrap()`. */
export function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : GENERIC_ACTION_ERROR;
}
