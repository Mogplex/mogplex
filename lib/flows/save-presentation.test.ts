import { describe, expect, it } from "vitest";
import { flowSaveStateLabel } from "./save-presentation";

describe("flowSaveStateLabel", () => {
  it("should read Saved only when nothing is waiting to reach the server", () => {
    expect(flowSaveStateLabel("saved", false)).toBe("Saved");
    expect(flowSaveStateLabel("idle", false)).toBe("Saved");
  });

  it("should read Unsaved for local edits and a queued autosave", () => {
    expect(flowSaveStateLabel("idle", true)).toBe("Unsaved");
    expect(flowSaveStateLabel("saved", true)).toBe("Unsaved");
    expect(flowSaveStateLabel("pending", false)).toBe("Unsaved");
  });

  it("should report an in-flight save and a failed one", () => {
    expect(flowSaveStateLabel("saving", true)).toBe("Saving…");
    expect(flowSaveStateLabel("error", true)).toBe("Save failed");
  });
});
