import { describe, expect, it } from "vitest";

import { runStatusIcon } from "./run-status-icon";

describe("runStatusIcon", () => {
  it("should map each run status to its board glyph", () => {
    expect(runStatusIcon("running")).toBe("run");
    expect(runStatusIcon("pending")).toBe("queued");
    expect(runStatusIcon("success")).toBe("done");
    expect(runStatusIcon("failed")).toBe("fail");
    expect(runStatusIcon("cancelled")).toBe("paused");
  });

  it("should mark work waiting on a person with the exclamation", () => {
    expect(runStatusIcon("running", true)).toBe("warn");
    expect(runStatusIcon("awaiting_input")).toBe("warn");
  });

  it("should flag an unknown status for a look", () => {
    expect(runStatusIcon("mystery")).toBe("warn");
  });
});
