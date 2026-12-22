import { describe, expect, it } from "vitest";
import { fakeClock, testService } from "../test/pglite";

describe("Voter service", () => {
  it("reaches its own database", async () => {
    const clock = fakeClock(new Date("2026-12-22T12:00:00Z"));
    const { service } = await testService({ clock });

    await expect(service.health()).resolves.toEqual({
      database: "ok",
      checkedAt: new Date("2026-12-22T12:00:00Z"),
    });
  });
});
