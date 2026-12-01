import { describe, expect, it } from "vitest";
import {
  canRevertHunk,
  composeHunkPatch,
  findHunk,
  parseUnifiedDiff,
  quoteGitPath,
  splitRows,
  unquoteGitPath,
} from "./hunks";

// Captured from `git diff HEAD -- <path>` (git 2.x).
const MULTI_HUNK = `diff --git a/multi.txt b/multi.txt
index ac9837c..0da02c1 100644
--- a/multi.txt
+++ b/multi.txt
@@ -1,6 +1,6 @@
 line 1
 line 2
-line 3
+line three
 line 4
 line 5
 line 6
@@ -22,9 +22,10 @@ line 21
 line 22
 line 23
 line 24
-line 25
+line twenty-five
 line 26
 line 27
 line 28
 line 29
 line 30
+line 31
`;

const NO_NEWLINE_AT_EOF = `diff --git a/eof.txt b/eof.txt
index b9e9ab4..8782f52 100644
--- a/eof.txt
+++ b/eof.txt
@@ -1,3 +1,3 @@
 alpha
 beta
-gamma
\\ No newline at end of file
+GAMMA
\\ No newline at end of file
`;

const BINARY = `diff --git a/bin.dat b/bin.dat
index 8352675..c5793f9 100644
Binary files a/bin.dat and b/bin.dat differ
`;

const RENAME_WITH_EDIT = `diff --git a/old.txt b/new.txt
similarity index 75%
rename from old.txt
rename to new.txt
index b2f931a..b80f223 100644
--- a/old.txt
+++ b/new.txt
@@ -1,5 +1,5 @@
 one
 two
-three
+THREE
 four
 five
`;

const QUOTED_NEW_FILE = `diff --git "a/caf\\303\\251 \\303\\274.txt" "b/caf\\303\\251 \\303\\274.txt"
new file mode 100644
index 0000000..587be6b
--- /dev/null
+++ "b/caf\\303\\251 \\303\\274.txt"\t
@@ -0,0 +1 @@
+x
`;

// A removed line that itself starts with "-- " must stay inside its hunk,
// and the next file's "--- " header must not be read as a removed line.
const DASHES = `--- a/notes.md
+++ b/notes.md
@@ -1,2 +1,1 @@
--- not a header
 keep
--- a/other.md
+++ b/other.md
@@ -1 +1 @@
-before
+after
`;

describe("parseUnifiedDiff", () => {
  it("splits a file into hunks with old and new line numbers", () => {
    const [file] = parseUnifiedDiff(MULTI_HUNK);
    expect(file?.oldPath).toBe("multi.txt");
    expect(file?.newPath).toBe("multi.txt");
    expect(file?.hunks.map((hunk) => hunk.header)).toEqual([
      "@@ -1,6 +1,6 @@",
      "@@ -22,9 +22,10 @@",
    ]);
    const second = file?.hunks[1];
    expect(second?.section).toBe("line 21");
    expect(second?.lines.find((line) => line.kind === "del")).toEqual({
      kind: "del",
      text: "line 25",
      oldLine: 25,
      newLine: null,
    });
    expect(second?.lines.at(-1)).toEqual({
      kind: "add",
      text: "line 31",
      oldLine: null,
      newLine: 31,
    });
  });

  it("keeps each hunk's raw text so the patch can be rebuilt exactly", () => {
    const [file] = parseUnifiedDiff(MULTI_HUNK);
    const raws = file?.hunks.map((hunk) => hunk.raw).join("") ?? "";
    expect(MULTI_HUNK.endsWith(raws)).toBe(true);
    expect(file?.hunks[0]?.raw.startsWith("@@ -1,6 +1,6 @@\n line 1")).toBe(
      true
    );
  });

  it("keeps no-newline markers inside the hunk", () => {
    const [file] = parseUnifiedDiff(NO_NEWLINE_AT_EOF);
    const kinds = file?.hunks[0]?.lines.map((line) => line.kind);
    expect(kinds).toEqual([
      "context",
      "context",
      "del",
      "no-newline",
      "add",
      "no-newline",
    ]);
    expect(file?.hunks[0]?.raw.endsWith("\\ No newline at end of file\n")).toBe(
      true
    );
  });

  it("marks binary files and gives them no hunks", () => {
    const [file] = parseUnifiedDiff(BINARY);
    expect(file?.binary).toBe(true);
    expect(file?.hunks).toEqual([]);
    expect(file && canRevertHunk(file)).toBe(false);
  });

  it("reads rename headers and the destination path", () => {
    const [file] = parseUnifiedDiff(RENAME_WITH_EDIT);
    expect(file?.isRename).toBe(true);
    expect(file?.oldPath).toBe("old.txt");
    expect(file?.newPath).toBe("new.txt");
    expect(file?.hunks).toHaveLength(1);
    expect(file && canRevertHunk(file)).toBe(true);
  });

  it("decodes quoted non-ASCII paths and treats new files as whole-file only", () => {
    const [file] = parseUnifiedDiff(QUOTED_NEW_FILE);
    expect(file?.newPath).toBe("café ü.txt");
    expect(file?.isNew).toBe(true);
    expect(file && canRevertHunk(file)).toBe(false);
  });

  it("ends hunks by line count, not by a line that looks like a header", () => {
    const files = parseUnifiedDiff(DASHES);
    expect(files.map((file) => file.newPath)).toEqual(["notes.md", "other.md"]);
    expect(files[0]?.hunks[0]?.lines.map((line) => line.text)).toEqual([
      "-- not a header",
      "keep",
    ]);
    expect(files[1]?.hunks[0]?.raw).toBe("@@ -1 +1 @@\n-before\n+after\n");
  });

  it("parses several files from one patch", () => {
    const files = parseUnifiedDiff(MULTI_HUNK + BINARY + RENAME_WITH_EDIT);
    expect(files.map((file) => file.newPath)).toEqual([
      "multi.txt",
      "bin.dat",
      "new.txt",
    ]);
  });
});

describe("composeHunkPatch", () => {
  it("builds a single-hunk patch against the file's current path", () => {
    const [file] = parseUnifiedDiff(MULTI_HUNK);
    if (!file?.hunks[1]) throw new Error("fixture");
    expect(composeHunkPatch(file, file.hunks[1])).toBe(
      `--- "a/multi.txt"\n+++ "b/multi.txt"\n${file.hunks[1].raw}`
    );
  });

  it("edits a renamed file in place instead of renaming it back", () => {
    const [file] = parseUnifiedDiff(RENAME_WITH_EDIT);
    if (!file?.hunks[0]) throw new Error("fixture");
    const patch = composeHunkPatch(file, file.hunks[0]);
    expect(patch.startsWith('--- "a/new.txt"\n+++ "b/new.txt"\n@@')).toBe(true);
    expect(patch).not.toContain("rename");
  });

  it("refuses files that can only be reverted whole", () => {
    const [file] = parseUnifiedDiff(QUOTED_NEW_FILE);
    if (!file?.hunks[0]) throw new Error("fixture");
    expect(() => composeHunkPatch(file, file.hunks[0] as never)).toThrow(
      /whole file/
    );
  });
});

describe("findHunk", () => {
  it("matches a hunk only when its text is unchanged", () => {
    const files = parseUnifiedDiff(MULTI_HUNK);
    const raw = files[0]?.hunks[1]?.raw ?? "";
    expect(findHunk(files, raw)?.hunk.header).toBe("@@ -22,9 +22,10 @@");
    expect(findHunk(files, raw.replace("twenty-five", "25!"))).toBeNull();
  });
});

describe("git path quoting", () => {
  it("round-trips special characters through git's C-style quoting", () => {
    const path = 'dir/"quote" \\ tab\tcafé.txt';
    expect(unquoteGitPath(quoteGitPath(path))).toBe(path);
    expect(quoteGitPath("café")).toBe('"caf\\303\\251"');
  });
});

describe("splitRows", () => {
  it("pairs removals with the additions that follow them", () => {
    const [file] = parseUnifiedDiff(NO_NEWLINE_AT_EOF);
    if (!file?.hunks[0]) throw new Error("fixture");
    const rows = splitRows(file.hunks[0]);
    expect(
      rows.map((row) => [row.left?.text ?? null, row.right?.text ?? null])
    ).toEqual([
      ["alpha", "alpha"],
      ["beta", "beta"],
      ["gamma", "GAMMA"],
    ]);
    expect(rows[2]?.right?.index).toBe(4);
  });

  it("leaves a blank side when a run has more lines on one side", () => {
    const [file] = parseUnifiedDiff(MULTI_HUNK);
    if (!file?.hunks[1]) throw new Error("fixture");
    const last = splitRows(file.hunks[1]).at(-1);
    expect(last?.left).toBeNull();
    expect(last?.right?.text).toBe("line 31");
  });
});
