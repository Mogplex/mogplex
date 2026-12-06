import { describe, expect, it } from "vitest";
import { lastSessionByRepo, projectHelperText } from "./project-helper";

const NOW = Date.parse("2026-12-01T12:00:00Z");

describe("projectHelperText", () => {
  it("should join the branch and how long ago the last session moved", () => {
    expect(projectHelperText("main", "2026-12-01T11:48:00Z", NOW)).toBe(
      "main · last session 12m ago"
    );
  });

  it("should show the branch alone when the project has no sessions", () => {
    expect(projectHelperText("main", null, NOW)).toBe("main");
  });

  it("should show the last session alone when the branch is unknown", () => {
    expect(projectHelperText(null, "2026-12-01T09:00:00Z", NOW)).toBe(
      "last session 3h ago"
    );
  });

  it("should have no helper with neither", () => {
    expect(projectHelperText(null, null, NOW)).toBeNull();
  });
});

describe("lastSessionByRepo", () => {
  it("should keep the newest session per repo and skip unlinked sessions", () => {
    const latest = lastSessionByRepo([
      { repo_id: "a", updated_at: "2026-12-01T10:00:00Z" },
      { repo_id: "a", updated_at: "2026-12-01T11:00:00Z" },
      { repo_id: "b", updated_at: "2026-12-01T09:00:00Z" },
      { repo_id: null, updated_at: "2026-12-01T11:59:00Z" },
    ]);
    expect([...latest]).toEqual([
      ["a", "2026-12-01T11:00:00Z"],
      ["b", "2026-12-01T09:00:00Z"],
    ]);
  });
});
