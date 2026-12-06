import { describe, expect, it } from "vitest";
import { ruleExcerpt, ruleUsageCounts, ruleUsageLabel } from "./rule-text";

describe("ruleExcerpt", () => {
  it("should skip the heading and strip markdown from the first prose line", () => {
    expect(
      ruleExcerpt(
        "# Testing policy\n\nEvery **behavior** change ships with a `test`.\n- more"
      )
    ).toBe("Every behavior change ships with a test.");
  });

  it("should read list items and links as plain text", () => {
    expect(
      ruleExcerpt(
        "## Commits\n- Use [conventional commits](https://x.dev): feat:"
      )
    ).toBe("Use conventional commits: feat:");
  });

  it("should keep identifiers and arithmetic that only look like emphasis", () => {
    expect(
      ruleExcerpt("Filter on user_id and keep 2 * 3 rows, _not_ more.")
    ).toBe("Filter on user_id and keep 2 * 3 rows, not more.");
  });

  it("should skip a fenced code block before the prose", () => {
    expect(ruleExcerpt("```ts\nconst a = 1;\n```\nPrefer const.")).toBe(
      "Prefer const."
    );
  });

  it("should fall back to the heading when there is no prose", () => {
    expect(ruleExcerpt("# draft.md\n\n")).toBe("draft.md");
  });
});

describe("ruleUsageCounts", () => {
  it("should count each agent once per rule", () => {
    const counts = ruleUsageCounts([
      { rule_ids: ["a", "b", "a"] },
      { rule_ids: ["a"] },
      {},
    ]);
    expect(counts.get("a")).toBe(2);
    expect(counts.get("b")).toBe(1);
    expect(counts.get("c")).toBeUndefined();
  });
});

describe("ruleUsageLabel", () => {
  it("should pluralise the agent count", () => {
    expect([0, 1, 4].map(ruleUsageLabel)).toEqual([
      "not used by any agent",
      "used by 1 agent",
      "used by 4 agents",
    ]);
  });
});
