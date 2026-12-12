import { describe, expect, it } from "vitest";
import { isStale, nextScheduledAt } from "./reminder-schedule";

const at = (iso: string) => new Date(iso);

describe("nextScheduledAt", () => {
  it("moves an on-time reminder by one step", () => {
    const due = at("2026-12-12T08:00:00Z");
    const now = at("2026-12-12T08:03:00Z");
    expect(nextScheduledAt(due, "DAILY", now)).toEqual(at("2026-12-13T08:00:00Z"));
    expect(nextScheduledAt(due, "WEEKLY", now)).toEqual(at("2026-12-19T08:00:00Z"));
    expect(nextScheduledAt(due, "MONTHLY", now)).toEqual(at("2027-01-12T08:00:00Z"));
    expect(nextScheduledAt(due, "YEARLY", now)).toEqual(at("2027-12-12T08:00:00Z"));
  });

  it("catches a stale reminder up in one step, to the first time after now", () => {
    const due = at("2026-10-01T08:00:00Z");
    const now = at("2026-12-12T09:00:00Z");
    expect(nextScheduledAt(due, "DAILY", now)).toEqual(at("2026-12-13T08:00:00Z"));
    expect(nextScheduledAt(due, "WEEKLY", now)).toEqual(at("2026-12-17T08:00:00Z"));
    expect(nextScheduledAt(due, "MONTHLY", now)).toEqual(at("2027-01-01T08:00:00Z"));
    expect(nextScheduledAt(due, "YEARLY", now)).toEqual(at("2027-10-01T08:00:00Z"));
  });

  it("never returns now itself", () => {
    const due = at("2026-12-11T08:00:00Z");
    expect(nextScheduledAt(due, "DAILY", at("2026-12-12T08:00:00Z"))).toEqual(
      at("2026-12-13T08:00:00Z")
    );
  });

  it("keeps the day of the month, clamped to short months", () => {
    const due = at("2027-01-31T08:00:00Z");
    expect(nextScheduledAt(due, "MONTHLY", at("2027-01-31T08:05:00Z"))).toEqual(
      at("2027-02-28T08:00:00Z")
    );
    expect(nextScheduledAt(due, "MONTHLY", at("2027-03-01T00:00:00Z"))).toEqual(
      at("2027-03-31T08:00:00Z")
    );
    expect(
      nextScheduledAt(at("2028-02-29T08:00:00Z"), "YEARLY", at("2028-03-01T00:00:00Z"))
    ).toEqual(at("2029-02-28T08:00:00Z"));
  });
});

describe("isStale", () => {
  it("is stale only after an hour", () => {
    const due = at("2026-12-12T08:00:00Z");
    expect(isStale(due, at("2026-12-12T08:55:00Z"))).toBe(false);
    expect(isStale(due, at("2026-12-12T09:01:00Z"))).toBe(true);
  });
});
