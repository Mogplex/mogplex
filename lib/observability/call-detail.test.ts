import { describe, expect, it } from "vitest";
import {
  cachedInputLabel,
  callCostSourceLabel,
  callCostStateLabel,
  callEventIcon,
  callEventLabel,
  callEventTime,
} from "./call-detail";

describe("call detail labels", () => {
  it("should name the cost source", () => {
    expect(callCostSourceLabel("gateway", true)).toBe("AI Gateway");
    expect(callCostSourceLabel("trigger", true)).toBe("Awaiting AI Gateway");
    expect(callCostSourceLabel("trigger", false)).toBe("Runtime estimate");
    expect(callCostSourceLabel(null, false)).toBe("—");
  });

  it("should claim reconciliation only for a gateway-reconciled cost", () => {
    expect(callCostStateLabel("reconciled")).toBe("Reconciled");
    expect(callCostStateLabel("known")).toBe("Recorded");
    expect(callCostStateLabel("partial")).toBe("Partial");
    expect(callCostStateLabel("missing")).toBe("Success without cost");
  });

  it("should print cached input against all input, or nothing", () => {
    expect(cachedInputLabel(986_000, 1_240_000)).toBe("986K of 1.24M");
    expect(cachedInputLabel(0, 1_240_000)).toBeNull();
    expect(cachedInputLabel(null, 1_240_000)).toBeNull();
  });

  it("should label tool events by tool and the rest in words", () => {
    expect(
      callEventLabel({
        event_type: "tool_finished",
        tool_name: "read_file",
        message: null,
      })
    ).toBe("Tool call: read_file");
    expect(
      callEventLabel({ event_type: "finished", tool_name: null, message: null })
    ).toBe("Finished");
    expect(
      callEventLabel({
        event_type: "log",
        tool_name: null,
        message: "Retrying",
      })
    ).toBe("Retrying");
  });

  it("should pick a glyph per event", () => {
    expect(callEventIcon("failed")).toBe("fail");
    expect(callEventIcon("cancelled")).toBe("paused");
    expect(callEventIcon("tool_started")).toBe("run");
    expect(callEventIcon("tool_finished")).toBe("done");
  });

  it("should print a 24-hour wall-clock time", () => {
    expect(callEventTime("2026-12-05T14:01:07")).toBe("14:01:07");
    expect(callEventTime("nope")).toBe("—");
  });
});
