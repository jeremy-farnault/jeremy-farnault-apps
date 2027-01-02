import { describe, expect, it } from "vitest";
import { JOB_GROUPS, isJobGroup, jobGroupsOf } from "./job-groups";

describe("job groups", () => {
  it("sorts Wikidata's occupations into their group", () => {
    expect(jobGroupsOf(["film actor"])).toEqual(["actor"]);
    expect(jobGroupsOf(["Television Actress"])).toEqual(["actor"]);
    expect(jobGroupsOf(["singer-songwriter"])).toEqual(["singer"]);
    expect(jobGroupsOf(["rapper", "record producer"])).toEqual(["singer"]);
    expect(jobGroupsOf(["fashion model"])).toEqual(["model"]);
    expect(jobGroupsOf(["beauty pageant contestant"])).toEqual(["model"]);
    expect(jobGroupsOf(["association football player"])).toEqual(["athlete"]);
    expect(jobGroupsOf(["tennis player"])).toEqual(["athlete"]);
    expect(jobGroupsOf(["television presenter"])).toEqual(["tv-online"]);
    expect(jobGroupsOf(["YouTuber"])).toEqual(["tv-online"]);
  });

  it("puts someone in every group their occupations match, in a fixed order", () => {
    expect(jobGroupsOf(["singer", "film actor", "model"])).toEqual(["actor", "singer", "model"]);
  });

  it("leaves out occupations that belong to no group", () => {
    expect(jobGroupsOf(["politician", "businessperson"])).toEqual([]);
    expect(jobGroupsOf(["video game player", "poker player", "role model"])).toEqual([]);
    expect(jobGroupsOf([])).toEqual([]);
  });

  it("knows its own groups only", () => {
    expect(JOB_GROUPS.every((g) => isJobGroup(g.slug))).toBe(true);
    expect(isJobGroup("film actor")).toBe(false);
  });
});
