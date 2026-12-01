import { describe, expect, it } from "vitest";
import type { SandboxChangedFile } from "@/lib/sandbox/changes";
import {
  buildReviewComment,
  composeReviewMessage,
  formatReviewComment,
} from "./comments";
import { parseUnifiedDiff } from "./hunks";
import { reviewKeyAction, stepIndex } from "./keys";
import {
  countViewed,
  isViewed,
  parseViewedMarks,
  toggleViewed,
} from "./viewed";

const PATCH = `--- a/src/app.ts
+++ b/src/app.ts
@@ -10,4 +10,4 @@ export function main() {
 const a = 1;
-const old = 1;
+const fresh = 2;
 const b = \`x\`;
 return a;
`;

function hunk() {
  const found = parseUnifiedDiff(PATCH)[0]?.hunks[0];
  if (!found) throw new Error("fixture");
  return found;
}

function file(overrides: Partial<SandboxChangedFile> = {}): SandboxChangedFile {
  return {
    path: "src/app.ts",
    status: "modified",
    additions: 1,
    deletions: 1,
    ...overrides,
  };
}

describe("review comments", () => {
  it("names the file, current line, and hunk, and quotes nearby lines", () => {
    const comment = buildReviewComment({
      id: "c1",
      path: "src/app.ts",
      hunk: hunk(),
      index: 2,
      body: "  Keep the old name  ",
    });
    expect(comment).not.toBeNull();
    if (!comment) return;
    expect(formatReviewComment(comment)).toBe(
      [
        "In src/app.ts at line 11 (@@ -10,4 +10,4 @@): Keep the old name",
        "```diff",
        " const a = 1;",
        "-const old = 1;",
        "+const fresh = 2;",
        " const b = `x`;",
        " return a;",
        "```",
      ].join("\n")
    );
  });

  it("points a comment on a removed line at the original file", () => {
    const comment = buildReviewComment({
      id: "c1",
      path: "src/app.ts",
      hunk: hunk(),
      index: 1,
      body: "Why remove this?",
    });
    expect(comment && formatReviewComment(comment)).toMatch(
      /^In src\/app\.ts at removed line 11 \(@@ -10,4 \+10,4 @@\): Why remove this\?/
    );
  });

  it("ignores empty comments", () => {
    expect(
      buildReviewComment({
        id: "c1",
        path: "src/app.ts",
        hunk: hunk(),
        index: 0,
        body: "   ",
      })
    ).toBeNull();
  });

  it("batches comments into one message in the order they were written", () => {
    const comments = [0, 4].map((index, n) =>
      buildReviewComment({
        id: `c${n}`,
        path: "src/app.ts",
        hunk: hunk(),
        index,
        body: `note ${n}`,
      })
    );
    const message = composeReviewMessage(
      comments.filter((comment) => comment !== null)
    );
    expect(message.indexOf("note 0")).toBeLessThan(message.indexOf("note 1"));
    expect(message).toContain("at line 10 ");
    expect(message).toContain("at line 13 ");
    expect(message.split("\n\nIn src/app.ts")).toHaveLength(2);
  });
});

describe("viewed marks", () => {
  it("drops malformed storage instead of trusting it", () => {
    expect(parseViewedMarks("not json")).toEqual({});
    expect(parseViewedMarks("[1,2]")).toEqual({});
    expect(parseViewedMarks('{"a.ts":"x","b.ts":3}')).toEqual({ "a.ts": "x" });
  });

  it("toggles a file and counts it as viewed", () => {
    const marks = toggleViewed({}, file());
    expect(isViewed(marks, file())).toBe(true);
    expect(countViewed(marks, [file(), file({ path: "other.ts" })])).toBe(1);
    expect(isViewed(toggleViewed(marks, file()), file())).toBe(false);
  });

  it("reads as unviewed once the agent changes the file again", () => {
    const marks = toggleViewed({}, file());
    expect(isViewed(marks, file({ additions: 4 }))).toBe(false);
  });

  it("reads as unviewed after an edit that keeps the line counts", () => {
    const marks = toggleViewed({}, file({ contentHash: "blob-a" }));
    expect(isViewed(marks, file({ contentHash: "blob-a" }))).toBe(true);
    expect(isViewed(marks, file({ contentHash: "blob-b" }))).toBe(false);
  });
});

describe("review keys", () => {
  const base = {
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    editable: false,
  };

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

  it("does nothing while typing or with a modifier held", () => {
    expect(reviewKeyAction({ ...base, key: "j", editable: true })).toBeNull();
    expect(reviewKeyAction({ ...base, key: "v", metaKey: true })).toBeNull();
    expect(reviewKeyAction({ ...base, key: "x" })).toBeNull();
  });

  it("steps through items and stops at either end", () => {
    expect(stepIndex(-1, 3, 1)).toBe(0);
    expect(stepIndex(-1, 3, -1)).toBe(2);
    expect(stepIndex(2, 3, 1)).toBe(2);
    expect(stepIndex(0, 3, -1)).toBe(0);
    expect(stepIndex(0, 0, 1)).toBe(-1);
  });
});
