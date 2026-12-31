import { describe, expect, it } from "vitest";
import { newPasswordProblem } from "./password-rules";

describe("newPasswordProblem", () => {
  it("accepts a long enough password typed twice", () => {
    expect(newPasswordProblem("correct horse", "correct horse")).toBeNull();
  });

  it("refuses a short one, then a mismatch", () => {
    expect(newPasswordProblem("short", "short")).toMatch(/8 characters/);
    expect(newPasswordProblem("correct horse", "correct hose")).toMatch(/match/);
  });
});
