import { describe, expect, it } from "vitest";
import { minutesToTime, prepareChartData, timeToMinutes } from "./chart-data";

describe("timeToMinutes", () => {
  it("reads a time of day", () => {
    expect(timeToMinutes("07:30")).toBe(450);
    expect(timeToMinutes("23:59")).toBe(1439);
  });

  it("refuses what isn't one", () => {
    expect(timeToMinutes("7m")).toBeNull();
    expect(timeToMinutes("25:00")).toBeNull();
  });
});

describe("minutesToTime", () => {
  it("writes HH:MM", () => {
    expect(minutesToTime(450)).toBe("07:30");
    expect(minutesToTime(0)).toBe("00:00");
  });
});

describe("prepareChartData", () => {
  const logs = [
    { date: "2026-01-01", value: "07:30" },
    { date: "2026-01-03", value: "08:00" },
  ];

  it("plots times as minutes and leaves missed days as gaps", () => {
    expect(prepareChartData(logs, "time", "2026-01-01", "2026-01-03")).toEqual([
      { date: "2026-01-01", value: 450 },
      { date: "2026-01-02", value: null },
      { date: "2026-01-03", value: 480 },
    ]);
  });

  it("counts a missed day as not done for a yes/no habit", () => {
    expect(
      prepareChartData(
        [{ date: "2026-01-02", value: "true" }],
        "boolean",
        "2026-01-01",
        "2026-01-02"
      )
    ).toEqual([
      { date: "2026-01-01", value: 0 },
      { date: "2026-01-02", value: 1 },
    ]);
  });

  it("leaves missed days as gaps for a number habit", () => {
    expect(
      prepareChartData([{ date: "2026-01-01", value: "3" }], "numeric", "2026-01-01", "2026-01-02")
    ).toEqual([
      { date: "2026-01-01", value: 3 },
      { date: "2026-01-02", value: null },
    ]);
  });
});
