import { describe, expect, it } from "vitest";
import { presentRunStatus } from "./status-presentation";

describe("presentRunStatus", () => {
  it("should stay neutral when the run snapshot has not loaded", () => {
    expect(presentRunStatus(null, false)).toEqual({
      kind: "loading",
      running: false,
    });
  });

  it("should report an unavailable status when the first load failed", () => {
    expect(presentRunStatus(null, true)).toEqual({
      kind: "unavailable",
      label: "Run status unavailable",
      running: false,
    });
  });

  it("should show the working label only for a resolved active run", () => {
    expect(presentRunStatus("pending", false)).toEqual({
      kind: "resolved",
      label: "Agent is working",
      running: true,
    });
    expect(presentRunStatus("streaming", false)).toMatchObject({
      label: "Agent is working",
      running: true,
    });
  });

  it("should present finished and paused runs as not running", () => {
    expect(presentRunStatus("success", false)).toEqual({
      kind: "resolved",
      label: "Agent finished",
      running: false,
    });
    expect(presentRunStatus("failed", false)).toMatchObject({
      label: "Run failed",
      running: false,
    });
    expect(presentRunStatus("cancelled", false)).toMatchObject({
      label: "Run cancelled",
      running: false,
    });
    expect(presentRunStatus("awaiting_input", false)).toMatchObject({
      label: "Waiting for input",
      running: false,
    });
  });

  it("should prefer a resolved status over an earlier load failure", () => {
    expect(presentRunStatus("success", true)).toMatchObject({
      kind: "resolved",
      label: "Agent finished",
    });
  });
});
