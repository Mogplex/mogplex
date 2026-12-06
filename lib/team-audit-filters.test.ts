import { describe, expect, it } from "vitest";
import {
  NO_TEAM_AUDIT_FILTERS,
  parseTeamAuditFilters,
  teamAuditFilterParams,
} from "./team-audit-filters";

const parse = (query: string) =>
  parseTeamAuditFilters(new URLSearchParams(query));

describe("parseTeamAuditFilters", () => {
  it("returns no filters for an empty query", () => {
    expect(parse("")).toEqual(NO_TEAM_AUDIT_FILTERS);
  });

  it("reads every filter the Audit page sends", () => {
    const actor = "00000000-0000-4000-8000-000000000001";
    expect(
      parse(`q=%20role%20&actor=${actor}&since=30&category=github`)
    ).toEqual({
      query: "role",
      actorUserId: actor,
      sinceDays: 30,
      category: "github",
    });
  });

  it.each([
    ["an actor that is not a uuid", "actor=user-2"],
    ["an unknown time window", "since=3"],
    ["an unknown category", "category=billing"],
    ["an oversized search", `q=${"a".repeat(201)}`],
  ])("rejects %s", (_label, query) => {
    expect(parse(query)).toBeNull();
  });

  it("round-trips through the search params it builds", () => {
    const filters = {
      query: "model",
      actorUserId: "00000000-0000-4000-8000-000000000002",
      sinceDays: 7 as const,
      category: "denied" as const,
    };
    expect(parse(teamAuditFilterParams(filters).toString())).toEqual(filters);
    expect(teamAuditFilterParams(NO_TEAM_AUDIT_FILTERS).toString()).toBe("");
  });
});
