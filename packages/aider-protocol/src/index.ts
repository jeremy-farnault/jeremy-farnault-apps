// What Aider (the Next.js app) and the Aider broker (on the Pi) say to each other. Both import
// it, so a model, a tool or an event can't drift between them.

/** The two models the broker runs, by the key Aider's picker uses. */
export const MODELS = [
  { key: "fast", id: "qwen2.5:3b-instruct", label: "Fast" },
  { key: "capable", id: "llama3.1:8b", label: "Capable" },
] as const;

export type ModelKey = (typeof MODELS)[number]["key"];

/** The broker's tools, by name, with the chip Aider shows when a reply used one. */
export const TOOLS = {
  workouts: { name: "get_workouts_in_range", label: "Looked up your workouts" },
  exercises: { name: "get_exercises_on_day", label: "Looked up your exercises" },
  topItems: { name: "get_top_items_in_list", label: "Checked your rankings" },
  assets: { name: "get_current_assets", label: "Checked your assets" },
  allocation: { name: "get_allocation", label: "Checked your allocation" },
  media: { name: "get_media_in_range", label: "Looked up your journal" },
  habitLogCount: { name: "get_habit_log_count", label: "Checked your habits" },
} as const;

const TOOL_LABELS: Record<string, string> = Object.fromEntries(
  Object.values(TOOLS).map((t) => [t.name, t.label])
);

/** The chip text for a tool; an unknown tool shows its raw name. */
export function toolLabel(name: string): string {
  return TOOL_LABELS[name] ?? name;
}

/** A turn a caller may send: the user's, or Aider's earlier reply. System and tool turns are the broker's own. */
export type ChatRequestMessage = { role: "user" | "assistant"; content: string };

export type ChatRequestBody = { model: string; messages: ChatRequestMessage[] };

export function isChatRequestMessage(value: unknown): value is ChatRequestMessage {
  if (typeof value !== "object" || value === null) return false;
  const { role, content } = value as { role?: unknown; content?: unknown };
  return (role === "user" || role === "assistant") && typeof content === "string";
}

export function isChatRequestBody(value: unknown): value is ChatRequestBody {
  if (typeof value !== "object" || value === null) return false;
  const { model, messages } = value as { model?: unknown; messages?: unknown };
  return (
    typeof model === "string" &&
    model.length > 0 &&
    Array.isArray(messages) &&
    messages.length > 0 &&
    messages.every(isChatRequestMessage)
  );
}

/** One line of the broker's NDJSON stream. */
export type BrokerStreamEvent =
  | { type: "meta"; model: string }
  // `arguments` is the raw JSON the model passed to the tool, so Aider can show what was
  // actually requested: the answer to "did it use my data or make it up?".
  | { type: "tool"; name: string; arguments?: string }
  | { type: "token"; content: string }
  | { type: "done" }
  | { type: "error"; message: string };

/** Reads one stream line; blank lines (heartbeats) and anything malformed give null. */
export function parseBrokerEvent(line: string): BrokerStreamEvent | null {
  if (!line.trim()) return null;
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const e = value as Record<string, unknown>;
  switch (e.type) {
    case "meta":
      return typeof e.model === "string" ? { type: "meta", model: e.model } : null;
    case "tool":
      if (typeof e.name !== "string") return null;
      return typeof e.arguments === "string"
        ? { type: "tool", name: e.name, arguments: e.arguments }
        : { type: "tool", name: e.name };
    case "token":
      return typeof e.content === "string" ? { type: "token", content: e.content } : null;
    case "done":
      return { type: "done" };
    case "error":
      return typeof e.message === "string" ? { type: "error", message: e.message } : null;
    default:
      return null;
  }
}
