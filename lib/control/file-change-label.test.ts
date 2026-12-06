import { describe, expect, it } from "vitest";
import { describeFileChange } from "./file-change-label";

describe("describeFileChange", () => {
  it("should name the change and its line counts", () => {
    expect(
      describeFileChange({
        path: "lib/a.ts",
        status: "modified",
        additions: 57,
        deletions: 31,
      })
    ).toBe("Modified · +57 −31");
  });

  it("should leave out a zero count", () => {
    expect(
      describeFileChange({
        path: "lib/b.ts",
        status: "added",
        additions: 41,
        deletions: 0,
      })
    ).toBe("Added · +41");
  });

  it("should give an untracked file with no counts just its status", () => {
    expect(
      describeFileChange({
        path: "notes.md",
        status: "untracked",
        additions: 0,
        deletions: 0,
      })
    ).toBe("New file");
  });

  it("should give an unchanged file no summary", () => {
    expect(describeFileChange(undefined)).toBeNull();
  });
});
