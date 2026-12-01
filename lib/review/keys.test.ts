import { describe, expect, it } from "vitest";
import { reviewKeyAction, stepIndex } from "./keys";

const base = { altKey: false, ctrlKey: false, metaKey: false, editable: false };

describe("reviewKeyAction", () => {
  it("maps j, k, v, ], and [ to review commands", () => {
    expect(
      ["j", "k", "v", "]", "["].map((key) => reviewKeyAction({ ...base, key }))
    ).toEqual([
      "next-file",
      "previous-file",
      "toggle-viewed",
      "next-hunk",
      "previous-hunk",
    ]);
  });

  it("does nothing while typing in a field", () => {
    for (const key of ["j", "k", "v", "]", "["]) {
      expect(reviewKeyAction({ ...base, key, editable: true })).toBeNull();
    }
  });

  it.each(["altKey", "ctrlKey", "metaKey"] as const)(
    "does nothing with %s held, leaving app shortcuts alone",
    (modifier) => {
      expect(
        reviewKeyAction({ ...base, key: "k", [modifier]: true })
      ).toBeNull();
    }
  );

  it("ignores unmapped and shifted keys", () => {
    expect(reviewKeyAction({ ...base, key: "x" })).toBeNull();
    expect(reviewKeyAction({ ...base, key: "J" })).toBeNull();
  });
});

describe("stepIndex", () => {
  it("starts at the first or last item when nothing is selected", () => {
    expect(stepIndex(-1, 3, 1)).toBe(0);
    expect(stepIndex(-1, 3, -1)).toBe(2);
  });

  it("moves one step and stops at either end", () => {
    expect(stepIndex(0, 3, 1)).toBe(1);
    expect(stepIndex(2, 3, -1)).toBe(1);
    expect(stepIndex(2, 3, 1)).toBe(2);
    expect(stepIndex(0, 3, -1)).toBe(0);
  });

  it("returns -1 when there is nothing to step through", () => {
    expect(stepIndex(0, 0, 1)).toBe(-1);
  });
});
