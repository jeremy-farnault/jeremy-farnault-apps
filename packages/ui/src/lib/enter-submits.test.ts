import { describe, expect, it } from "vitest";
import { enterSubmits } from "./enter-submits";

const enter = { key: "Enter", isComposing: false, metaKey: false, ctrlKey: false, shiftKey: false };
const dialog = document.createElement("div");

function input(type: string) {
  const el = document.createElement("input");
  el.type = type;
  return el;
}

describe("enterSubmits", () => {
  it("submits from a single-line field and from the dialog itself", () => {
    expect(enterSubmits(enter, input("text"), dialog)).toBe(true);
    expect(enterSubmits(enter, input("number"), dialog)).toBe(true);
    expect(enterSubmits(enter, dialog, dialog)).toBe(true);
  });

  it("leaves Enter alone in a textarea, unless Cmd or Ctrl is held", () => {
    const textarea = document.createElement("textarea");
    expect(enterSubmits(enter, textarea, dialog)).toBe(false);
    expect(enterSubmits({ ...enter, metaKey: true }, textarea, dialog)).toBe(true);
    expect(enterSubmits({ ...enter, ctrlKey: true }, textarea, dialog)).toBe(true);
  });

  it("leaves Enter to buttons, checkboxes and rich text", () => {
    expect(enterSubmits(enter, document.createElement("button"), dialog)).toBe(false);
    expect(enterSubmits(enter, input("checkbox"), dialog)).toBe(false);
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    // jsdom doesn't compute isContentEditable.
    Object.defineProperty(editor, "isContentEditable", { value: true });
    expect(enterSubmits(enter, editor, dialog)).toBe(false);
  });

  it("ignores IME composition, Shift+Enter and other keys", () => {
    expect(enterSubmits({ ...enter, isComposing: true }, input("text"), dialog)).toBe(false);
    expect(enterSubmits({ ...enter, shiftKey: true }, input("text"), dialog)).toBe(false);
    expect(enterSubmits({ ...enter, key: "a" }, input("text"), dialog)).toBe(false);
  });
});
