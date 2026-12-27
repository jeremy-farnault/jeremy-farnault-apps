import { describe, expect, it } from "vitest";
import { QUIET_UPDATE_MS, updateMode } from "./service-worker-register";

describe("updateMode", () => {
  it("takes a version found as the app opens without asking", () => {
    expect(updateMode(1500, false)).toBe("quiet");
  });

  it("asks once something was touched, however soon", () => {
    expect(updateMode(1500, true)).toBe("ask");
  });

  it("asks in an app that has been open a while", () => {
    expect(updateMode(QUIET_UPDATE_MS, false)).toBe("ask");
  });
});
