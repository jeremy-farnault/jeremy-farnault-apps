/** Input types where Enter means "done with this field", like in a native form. */
const TEXT_INPUT_TYPES = new Set([
  "text",
  "search",
  "email",
  "url",
  "tel",
  "password",
  "number",
  "date",
  "datetime-local",
  "month",
  "week",
  "time",
]);

/**
 * Whether an Enter keypress inside a modal should press its primary button. Like a native
 * form: Enter submits from a single-line field (or the dialog itself, when nothing inside has
 * focus), never from a textarea's newline, a button (Cancel, a Select trigger), a rich-text
 * editor or while an IME is composing. Cmd/Ctrl+Enter submits from a textarea too.
 */
export function enterSubmits(
  event: Pick<KeyboardEvent, "key" | "isComposing" | "metaKey" | "ctrlKey" | "shiftKey">,
  target: EventTarget | null,
  dialog: EventTarget | null
): boolean {
  if (event.key !== "Enter" || event.isComposing || event.shiftKey) return false;
  if (target === dialog) return true;
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLTextAreaElement) return event.metaKey || event.ctrlKey;
  if (target.isContentEditable) return false;
  return target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type);
}
