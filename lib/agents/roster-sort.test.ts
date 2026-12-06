import { describe, expect, it } from "vitest";
import {
  builtInCategoryRank,
  isRosterSort,
  sortRosterAgents,
} from "./roster-sort";

const agents = [
  { id: "a", name: "Charlie" },
  { id: "b", name: "alpha" },
  { id: "c", name: "Bravo" },
  { id: "d", name: "Delta" },
];
const usage = {
  b: { automations: [], runs: 2, lastRunAt: "2026-12-05T10:00:00Z" },
  c: { automations: [], runs: 1, lastRunAt: "2026-12-05T12:00:00Z" },
  d: { automations: [], runs: 0, lastRunAt: null },
};

describe("builtInCategoryRank", () => {
  it("should put PR review first and unknown categories after every built-in", () => {
    expect(builtInCategoryRank("code-review")).toBe(0);
    expect(builtInCategoryRank("seo")).toBe(8);
    expect(builtInCategoryRank("my-team")).toBe(9);
  });
});

describe("sortRosterAgents", () => {
  it("should put the most recent run first and never-run agents last in their order", () => {
    expect(
      sortRosterAgents(agents, "last-run", usage).map((a) => a.id)
    ).toEqual(["c", "b", "a", "d"]);
  });

  it("should sort by name without regard to case", () => {
    expect(sortRosterAgents(agents, "name", usage).map((a) => a.name)).toEqual([
      "alpha",
      "Bravo",
      "Charlie",
      "Delta",
    ]);
  });

  it("should leave the input order alone", () => {
    sortRosterAgents(agents, "name", usage);
    expect(agents[0].id).toBe("a");
  });
});

describe("isRosterSort", () => {
  it("should accept only the offered sorts", () => {
    expect(isRosterSort("last-run")).toBe(true);
    expect(isRosterSort("created")).toBe(false);
  });
});
