/**
 * "Viewed" marks for the review surface. A mark records the file's change
 * fingerprint, so a file the agent edits again after review reads as
 * unviewed. Stored per session in browser storage, which is untrusted input.
 */
import type { SandboxChangedFile } from "@/lib/sandbox/changes";

export type ViewedMarks = Record<string, string>;

export function reviewViewedStorageKey(sessionId: string) {
  return `mogplex.control.review.viewed.${sessionId}`;
}

export function fileFingerprint(file: SandboxChangedFile): string {
  return [
    file.status,
    file.previousPath ?? "",
    file.additions,
    file.deletions,
    file.contentHash ?? "",
  ].join(":");
}

/** Narrows stored JSON to path → fingerprint pairs, dropping anything else. */
export function parseViewedMarks(raw: string | null): ViewedMarks {
  if (!raw) return {};
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const marks: ViewedMarks = {};
  for (const [path, fingerprint] of Object.entries(value)) {
    if (typeof fingerprint === "string") marks[path] = fingerprint;
  }
  return marks;
}

export function isViewed(marks: ViewedMarks, file: SandboxChangedFile) {
  return marks[file.path] === fileFingerprint(file);
}

export function toggleViewed(
  marks: ViewedMarks,
  file: SandboxChangedFile
): ViewedMarks {
  const next = { ...marks };
  if (isViewed(marks, file)) delete next[file.path];
  else next[file.path] = fileFingerprint(file);
  return next;
}

export function countViewed(marks: ViewedMarks, files: SandboxChangedFile[]) {
  return files.filter((file) => isViewed(marks, file)).length;
}
