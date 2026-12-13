import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIME_ZONE,
  addDays,
  addMonths,
  currentMonth,
  dayOf,
  daysBetween,
  formatMonth,
  parseTimeZone,
  today,
} from "./dates";

// 2026-12-12 23:30 UTC: already the 13th in Stockholm, still the 12th in New York.
const NOW = new Date("2026-12-12T23:30:00Z");

describe("today", () => {
  it("is the day in the given time zone, not the UTC one", () => {
    expect(today("Europe/Stockholm", NOW)).toBe("2026-12-13");
    expect(today("America/New_York", NOW)).toBe("2026-12-12");
    expect(dayOf(NOW, "UTC")).toBe("2026-12-12");
  });

  it("gives the month too", () => {
    expect(currentMonth("Europe/Stockholm", new Date("2026-12-31T23:30:00Z"))).toBe("2027-01");
  });
});

describe("addDays and addMonths", () => {
  it("cross month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-11", 14)).toBe("2028-01");
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-12-13", "2026-12-01")).toBe(-12);
  });
});

describe("formatMonth", () => {
  it("shows the month itself, whatever the runtime's time zone", () => {
    expect(formatMonth("2026-12")).toBe("December 2026");
    expect(formatMonth("2026-12-01", "short")).toBe("Dec 2026");
    expect(formatMonth("2026-01", "compact")).toBe("Jan 26");
    expect(formatMonth("2026-01", "name")).toBe("Jan");
  });
});

describe("parseTimeZone", () => {
  it("keeps a valid zone and falls back otherwise", () => {
    expect(parseTimeZone("Asia/Tokyo")).toBe("Asia/Tokyo");
    expect(parseTimeZone("Not/AZone")).toBe(DEFAULT_TIME_ZONE);
    expect(parseTimeZone(undefined)).toBe(DEFAULT_TIME_ZONE);
  });
});
