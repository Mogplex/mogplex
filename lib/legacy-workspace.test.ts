import { describe, expect, it } from "vitest";
import {
  buildLegacyWorkspaceRedirect,
  isLegacyWorkspaceEnabled,
} from "./legacy-workspace";

describe("legacy workspace flag", () => {
  it("should stay off when the variable is unset or not an enabled value", () => {
    expect(isLegacyWorkspaceEnabled({})).toBe(false);
    for (const value of ["", "off", "0", "false"]) {
      expect(
        isLegacyWorkspaceEnabled({ MOGPLEX_LEGACY_WORKSPACE: value })
      ).toBe(false);
    }
  });

  it("should turn on for on, 1, true, and yes in any case", () => {
    for (const value of ["on", " ON ", "1", "true", "Yes"]) {
      expect(
        isLegacyWorkspaceEnabled({ MOGPLEX_LEGACY_WORKSPACE: value })
      ).toBe(true);
    }
  });
});

describe("legacy workspace redirect", () => {
  it("should send a bare workspace link to Command Center", () => {
    expect(buildLegacyWorkspaceRedirect("alex")).toBe("/alex/control");
  });

  it("should carry repo and run through and drop pane-only parameters", () => {
    expect(
      buildLegacyWorkspaceRedirect("acme", {
        repo: "repo-1",
        run: "run-9",
        pane: "terminal",
      })
    ).toBe("/acme/control?repo=repo-1&run=run-9");
  });

  it("should use the first value of a repeated parameter", () => {
    expect(
      buildLegacyWorkspaceRedirect("alex", { repo: ["repo-2", "repo-3"] })
    ).toBe("/alex/control?repo=repo-2");
  });
});
