import { describe, expect, it } from "vitest";
import { TOOLS, isChatRequestBody, parseBrokerEvent, toolLabel } from "./index";

describe("parseBrokerEvent", () => {
  it("reads each event type", () => {
    expect(parseBrokerEvent('{"type":"meta","model":"m"}')).toEqual({ type: "meta", model: "m" });
    expect(parseBrokerEvent('{"type":"tool","name":"t","arguments":"{}"}')).toEqual({
      type: "tool",
      name: "t",
      arguments: "{}",
    });
    expect(parseBrokerEvent('{"type":"token","content":"hi"}')).toEqual({
      type: "token",
      content: "hi",
    });
    expect(parseBrokerEvent('{"type":"done"}')).toEqual({ type: "done" });
    expect(parseBrokerEvent('{"type":"error","message":"x"}')).toEqual({
      type: "error",
      message: "x",
    });
  });

  it("skips heartbeats and malformed lines", () => {
    expect(parseBrokerEvent("")).toBeNull();
    expect(parseBrokerEvent("not json")).toBeNull();
    expect(parseBrokerEvent('{"type":"token"}')).toBeNull();
    expect(parseBrokerEvent('{"type":"other"}')).toBeNull();
  });
});

describe("isChatRequestBody", () => {
  it("accepts user and assistant turns only", () => {
    expect(isChatRequestBody({ model: "m", messages: [{ role: "user", content: "hi" }] })).toBe(
      true
    );
    expect(isChatRequestBody({ model: "m", messages: [{ role: "system", content: "x" }] })).toBe(
      false
    );
    expect(isChatRequestBody({ model: "", messages: [{ role: "user", content: "hi" }] })).toBe(
      false
    );
    expect(isChatRequestBody({ model: "m", messages: [] })).toBe(false);
  });
});

describe("toolLabel", () => {
  it("labels known tools and falls back to the raw name", () => {
    expect(toolLabel(TOOLS.assets.name)).toBe("Checked your assets");
    expect(toolLabel("mystery")).toBe("mystery");
  });
});
