import { describe, expect, it } from "vitest";
import type { SandboxChangedFile } from "@/lib/sandbox/changes";
import {
  countViewed,
  isViewed,
  parseViewedMarks,
  reviewViewedStorageKey,
  serializeViewedMarks,
  staleViewedKeys,
  toggleViewed,
  VIEWED_MARKS_RETENTION_MS,
} from "./viewed";

function file(overrides: Partial<SandboxChangedFile> = {}): SandboxChangedFile {
  return {
    path: "src/app.ts",
    status: "modified",
    additions: 1,
    deletions: 1,
    contentHash: "blob-a",
    ...overrides,
  };
}

const NOW = 1_800_000_000_000;

describe("viewed marks", () => {
  it("toggles a file and counts it as viewed", () => {
    const marks = toggleViewed({}, file());
    expect(isViewed(marks, file())).toBe(true);
    expect(countViewed(marks, [file(), file({ path: "other.ts" })])).toBe(1);
    expect(isViewed(toggleViewed(marks, file()), file())).toBe(false);
  });

  it("reads as unviewed when the same file at the same counts has new content", () => {
    const marks = toggleViewed({}, file());
    expect(isViewed(marks, file({ contentHash: "blob-b" }))).toBe(false);
    expect(countViewed(marks, [file({ contentHash: "blob-b" })])).toBe(0);
  });

  it.each([
    ["additions", { additions: 4 }],
    ["deletions", { deletions: 0 }],
    ["status", { status: "renamed" as const }],
    ["previous path", { previousPath: "src/old.ts" }],
  ])("reads as unviewed when the %s change", (_, change) => {
    const marks = toggleViewed({}, file());
    expect(isViewed(marks, file(change))).toBe(false);
  });

  it("marking a changed file again records its new fingerprint", () => {
    const edited = file({ contentHash: "blob-b" });
    const marks = toggleViewed(toggleViewed({}, file()), edited);
    expect(isViewed(marks, edited)).toBe(true);
    expect(isViewed(marks, file())).toBe(false);
  });
});

describe("viewed mark storage", () => {
  it("round-trips marks and removes the entry when none are left", () => {
    const marks = toggleViewed({}, file());
    expect(parseViewedMarks(serializeViewedMarks(marks, NOW))).toEqual(marks);
    expect(serializeViewedMarks({}, NOW)).toBeNull();
  });

  it.each([
    ["missing", null],
    ["invalid JSON", "not json"],
    ["an array", "[1,2]"],
    ["a bare mark map", '{"a.ts":"x"}'],
    ["a non-numeric timestamp", '{"updatedAt":"now","marks":{"a.ts":"x"}}'],
    ["marks as an array", '{"updatedAt":1,"marks":["x"]}'],
  ])("reads %s storage as no marks", (_, raw) => {
    expect(parseViewedMarks(raw)).toEqual({});
  });

  it("drops non-string fingerprints and keeps the rest", () => {
    expect(
      parseViewedMarks(
        '{"updatedAt":1,"marks":{"a.ts":"x","b.ts":3,"c.ts":null}}'
      )
    ).toEqual({ "a.ts": "x" });
  });

  it("prunes only review entries that are unreadable or past retention", () => {
    const fresh = reviewViewedStorageKey("fresh");
    const old = reviewViewedStorageKey("old");
    const broken = reviewViewedStorageKey("broken");
    const marks = toggleViewed({}, file());
    expect(
      staleViewedKeys(
        [
          [fresh, serializeViewedMarks(marks, NOW - 1000)],
          [
            old,
            serializeViewedMarks(marks, NOW - VIEWED_MARKS_RETENTION_MS - 1),
          ],
          [broken, "{"],
          ["mogplex.control.tools.width", "{"],
        ],
        NOW
      )
    ).toEqual([old, broken]);
  });
});
