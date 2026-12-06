import { describe, expect, it } from "vitest";
import { RUN_DETAILS_ORDER } from "./run-details-order";

describe("RUN_DETAILS_ORDER", () => {
  it("should give every section its own place in the phone column", () => {
    const places = Object.values(RUN_DETAILS_ORDER);
    expect(new Set(places).size).toBe(places.length);
  });

  it("should keep the board's order from the summary down to the technical details", () => {
    const sections = Object.entries(RUN_DETAILS_ORDER)
      .sort(([, a], [, b]) => a - b)
      .map(([section]) => section);
    expect(sections).toEqual([
      "summary",
      "actions",
      "nodes",
      "reason",
      "overview",
      "cancellation",
      "waits",
      "edits",
      "findings",
      "dispatch",
      "aiCalls",
      "technical",
    ]);
  });
});
