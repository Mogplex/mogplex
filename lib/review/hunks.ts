/**
 * Unified-diff hunks for the Control review surface: parse a `git diff`
 * into files and hunks, rebuild a minimal single-hunk patch that `git apply
 * -R` can reverse in the sandbox, and pair lines for the split view.
 * Pure functions only; callers own sandbox access.
 */

export type DiffLineKind = "context" | "add" | "del" | "no-newline";

export type DiffLine = {
  kind: DiffLineKind;
  /** Line content without its leading marker character. */
  text: string;
  oldLine: number | null;
  newLine: number | null;
};

export type DiffHunk = {
  /** The `@@ -a,b +c,d @@` range, without the trailing section heading. */
  header: string;
  /** Function or section heading git prints after the range, if any. */
  section: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
  /** The hunk exactly as it appeared in the patch, header included. */
  raw: string;
};

export type FileDiff = {
  oldPath: string | null;
  newPath: string | null;
  isNew: boolean;
  isDeleted: boolean;
  isRename: boolean;
  binary: boolean;
  hunks: DiffHunk[];
};

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/;
const MARKERS: Record<string, Exclude<DiffLineKind, "no-newline">> = {
  " ": "context",
  "+": "add",
  "-": "del",
};

/** Decodes git's C-style quoted path (`"a/caf\303\251"`) to a string. */
export function unquoteGitPath(token: string): string {
  if (!token.startsWith('"') || !token.endsWith('"') || token.length < 2) {
    return token;
  }
  const bytes: number[] = [];
  const body = token.slice(1, -1);
  const escapes: Record<string, number> = {
    a: 7,
    b: 8,
    t: 9,
    n: 10,
    v: 11,
    f: 12,
    r: 13,
    '"': 34,
    "\\": 92,
  };
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index] ?? "";
    if (char !== "\\") {
      bytes.push(...new TextEncoder().encode(char));
      continue;
    }
    const next = body[index + 1] ?? "";
    const octal = /^[0-7]{3}/.exec(body.slice(index + 1));
    if (octal) {
      bytes.push(Number.parseInt(octal[0], 8));
      index += 3;
    } else {
      bytes.push(escapes[next] ?? next.charCodeAt(0));
      index += 1;
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/** Quotes a path the way `git apply` reads it, whatever it contains. */
export function quoteGitPath(path: string): string {
  let quoted = "";
  for (const byte of new TextEncoder().encode(path)) {
    if (byte === 34 || byte === 92) quoted += `\\${String.fromCharCode(byte)}`;
    else if (byte < 32 || byte >= 127) {
      quoted += `\\${byte.toString(8).padStart(3, "0")}`;
    } else quoted += String.fromCharCode(byte);
  }
  return `"${quoted}"`;
}

function headerPath(rest: string): string | null {
  const token = rest.includes("\t") ? rest.slice(0, rest.indexOf("\t")) : rest;
  if (token === "/dev/null") return null;
  const path = unquoteGitPath(token.trimEnd());
  return /^[ab]\//.test(path) ? path.slice(2) : path;
}

function gitHeaderPaths(line: string): [string, string] | null {
  const rest = line.slice("diff --git ".length);
  const quoted = /^("(?:[^"\\]|\\.)*") ("(?:[^"\\]|\\.)*")$/.exec(rest);
  if (quoted?.[1] && quoted[2]) {
    return [headerPath(quoted[1]) ?? "", headerPath(quoted[2]) ?? ""];
  }
  // Unquoted names may contain spaces; git writes the same name twice
  // unless the file was renamed, so split at the matching midpoint.
  const half = (rest.length - 1) / 2;
  if (Number.isInteger(half) && rest[half] === " ") {
    const left = rest.slice(0, half);
    const right = rest.slice(half + 1);
    if (left.slice(2) === right.slice(2)) {
      return [headerPath(left) ?? "", headerPath(right) ?? ""];
    }
  }
  const split = rest.indexOf(" b/");
  if (split === -1) return null;
  return [
    headerPath(rest.slice(0, split)) ?? "",
    headerPath(rest.slice(split + 1)) ?? "",
  ];
}

function emptyFile(): FileDiff {
  return {
    oldPath: null,
    newPath: null,
    isNew: false,
    isDeleted: false,
    isRename: false,
    binary: false,
    hunks: [],
  };
}

function parseHunk(
  lines: string[],
  start: number
): { hunk: DiffHunk; next: number } | null {
  const headerLine = lines[start] ?? "";
  const match = HUNK_HEADER.exec(headerLine);
  if (!match) return null;
  const oldStart = Number(match[1]);
  const oldLines = match[2] ? Number(match[2]) : 1;
  const newStart = Number(match[3]);
  const newLines = match[4] ? Number(match[4]) : 1;
  const section = match[5] ?? "";
  const header = section
    ? headerLine.slice(0, headerLine.length - section.length).trimEnd()
    : headerLine.trimEnd();
  const parsed: DiffLine[] = [];
  let oldRemaining = oldLines;
  let newRemaining = newLines;
  let oldLine = oldStart;
  let newLine = newStart;
  let index = start + 1;
  // Hunk bodies end by count, not by pattern: a removed line reading
  // "-- foo" must not be mistaken for the next file's "--- " header.
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.startsWith("\\")) {
      parsed.push({
        kind: "no-newline",
        text: line,
        oldLine: null,
        newLine: null,
      });
      index += 1;
      continue;
    }
    if (oldRemaining <= 0 && newRemaining <= 0) break;
    // Some tools strip the single space from blank context lines.
    const kind = line === "" ? "context" : MARKERS[line[0] ?? ""];
    if (!kind) break;
    parsed.push({
      kind,
      text: line.slice(1),
      oldLine: kind === "add" ? null : oldLine,
      newLine: kind === "del" ? null : newLine,
    });
    if (kind !== "add") {
      oldLine += 1;
      oldRemaining -= 1;
    }
    if (kind !== "del") {
      newLine += 1;
      newRemaining -= 1;
    }
    index += 1;
  }
  return {
    hunk: {
      header,
      section,
      oldStart,
      oldLines,
      newStart,
      newLines,
      lines: parsed,
      raw: `${lines.slice(start, index).join("\n")}\n`,
    },
    next: index,
  };
}

/** Parses `git diff` (or plain unified diff) output into files and hunks. */
export function parseUnifiedDiff(patch: string): FileDiff[] {
  const lines = patch.split("\n");
  if (lines.at(-1) === "") lines.pop();
  const files: FileDiff[] = [];
  let file: FileDiff | null = null;
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.startsWith("diff --git ")) {
      file = emptyFile();
      const paths = gitHeaderPaths(line);
      if (paths) [file.oldPath, file.newPath] = paths;
      files.push(file);
    } else if (
      line.startsWith("--- ") &&
      lines[index + 1]?.startsWith("+++ ")
    ) {
      if (!file || file.hunks.length > 0) {
        file = emptyFile();
        files.push(file);
      }
      file.oldPath = headerPath(line.slice(4));
      file.newPath = headerPath((lines[index + 1] ?? "").slice(4));
      if (file.oldPath === null) file.isNew = true;
      if (file.newPath === null) file.isDeleted = true;
      index += 2;
      continue;
    } else if (file && line.startsWith("@@ ")) {
      const parsed = parseHunk(lines, index);
      if (parsed) {
        file.hunks.push(parsed.hunk);
        index = parsed.next;
        continue;
      }
    } else if (file) {
      if (line.startsWith("new file mode")) file.isNew = true;
      else if (line.startsWith("deleted file mode")) file.isDeleted = true;
      else if (line.startsWith("rename from ")) {
        file.isRename = true;
        file.oldPath = unquoteGitPath(line.slice("rename from ".length));
      } else if (line.startsWith("rename to ")) {
        file.isRename = true;
        file.newPath = unquoteGitPath(line.slice("rename to ".length));
      } else if (
        line === "GIT binary patch" ||
        (line.startsWith("Binary files ") && line.endsWith(" differ"))
      ) {
        file.binary = true;
      }
    }
    index += 1;
  }
  return files;
}

/**
 * A hunk can be reversed on its own only when it edits an existing text
 * file in place. New, deleted, and binary files revert as a whole file.
 */
export function canRevertHunk(file: FileDiff): boolean {
  return (
    !file.binary && !file.isNew && !file.isDeleted && file.newPath !== null
  );
}

/**
 * A one-hunk patch against the file's current path. Renames are written
 * as an in-place edit of the destination so reversing the hunk never moves
 * the file back.
 */
export function composeHunkPatch(file: FileDiff, hunk: DiffHunk): string {
  if (!canRevertHunk(file) || file.newPath === null) {
    throw new TypeError("This change can only be reverted as a whole file");
  }
  const path = file.newPath;
  return `--- ${quoteGitPath(`a/${path}`)}\n+++ ${quoteGitPath(`b/${path}`)}\n${hunk.raw}`;
}

/** Finds the file and hunk whose text matches `raw` exactly. */
export function findHunk(
  files: FileDiff[],
  raw: string
): { file: FileDiff; hunk: DiffHunk } | null {
  for (const file of files) {
    const hunk = file.hunks.find((candidate) => candidate.raw === raw);
    if (hunk) return { file, hunk };
  }
  return null;
}

export type SplitRow = {
  left: (DiffLine & { index: number }) | null;
  right: (DiffLine & { index: number }) | null;
};

/**
 * Side-by-side rows: context lines span both sides; each run of removals
 * pairs with the additions that follow it. `index` points into hunk.lines.
 */
export function splitRows(hunk: DiffHunk): SplitRow[] {
  const rows: SplitRow[] = [];
  let removed: Array<DiffLine & { index: number }> = [];
  let added: Array<DiffLine & { index: number }> = [];
  const flush = () => {
    for (let row = 0; row < Math.max(removed.length, added.length); row += 1) {
      rows.push({ left: removed[row] ?? null, right: added[row] ?? null });
    }
    removed = [];
    added = [];
  };
  for (const [index, line] of hunk.lines.entries()) {
    if (line.kind === "no-newline") continue;
    const entry = { ...line, index };
    if (line.kind === "del") {
      if (added.length > 0) flush();
      removed.push(entry);
    } else if (line.kind === "add") added.push(entry);
    else {
      flush();
      rows.push({ left: entry, right: entry });
    }
  }
  flush();
  return rows;
}
