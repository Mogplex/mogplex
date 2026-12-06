import { describe, expect, it } from "vitest";

import { runCostLabel, runElapsed, runHarnessLabel } from "./run-properties";

describe("run inspector properties", () => {
  it("should mark cost as running total while the run is active", () => {
    expect(runCostLabel("running", 0.42)).toBe("$0.42 so far");
    expect(runCostLabel("awaiting_input", 0.18)).toBe("$0.18 so far");
  });

  it("should print final, partial and unrecorded cost", () => {
    expect(runCostLabel("success", 1.08)).toBe("$1.08");
    expect(runCostLabel("failed", 2.64)).toBe("$2.64 partial");
    expect(runCostLabel("cancelled", 0)).toBe("$0.00");
    expect(runCostLabel("success", null)).toBe("—");
  });

  it("should label elapsed time by whether the run is still going", () => {
    expect(runElapsed("running", "1m 52s", 1)).toEqual({
      label: "Elapsed",
      value: "1m 52s at update · attempt 1",
    });
    expect(runElapsed("success", "1m 10s", 2)).toEqual({
      label: "Duration",
      value: "1m 10s · attempt 2",
    });
  });

  it("should name known harnesses and pass others through", () => {
    expect(runHarnessLabel({ harness: "codex" })).toBe("Codex");
    expect(runHarnessLabel({ harness: "claude-code" })).toBe("Claude Code");
    expect(runHarnessLabel({ harness: "constructor" })).toBe("constructor");
    expect(runHarnessLabel({ harness: "opencode" })).toBe("opencode");
    expect(runHarnessLabel({})).toBeNull();
    expect(runHarnessLabel(null)).toBeNull();
  });
});
