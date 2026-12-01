/**
 * "Viewed" marks for the review surface. A mark records the file's change
 * fingerprint, so a file the agent edits again after review reads as
 * unviewed. Stored per session in browser storage, which is untrusted input.
 */
import type { SandboxChangedFile } from "@/lib/sandbox/changes";

export type ViewedMarks = Record<string, string>;

const STORAGE_PREFIX = "mogplex.control.review.viewed.";

export function reviewViewedStorageKey(sessionId: string) {
  return `${STORAGE_PREFIX}${sessionId}`;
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

function parseRecord(raw: string | null): ViewedMarks | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { marks } = value as Record<string, unknown>;
  if (!marks || typeof marks !== "object" || Array.isArray(marks)) return null;
  const narrowed: ViewedMarks = {};
  for (const [path, fingerprint] of Object.entries(marks)) {
    if (typeof fingerprint === "string") narrowed[path] = fingerprint;
  }
  return narrowed;
}

/** Narrows stored JSON to path → fingerprint pairs, dropping anything else. */
export function parseViewedMarks(raw: string | null): ViewedMarks {
  return parseRecord(raw) ?? {};
}

/** The stored form of a session's marks; null means remove the entry. */
export function serializeViewedMarks(marks: ViewedMarks): string | null {
  if (Object.keys(marks).length === 0) return null;
  return JSON.stringify({ marks });
}

/**
 * Storage keys holding review marks that cannot be read. Other keys are
 * never returned.
 */
export function unreadableViewedKeys(
  entries: Array<[key: string, raw: string | null]>
): string[] {
  return entries
    .filter(([key, raw]) => key.startsWith(STORAGE_PREFIX) && !parseRecord(raw))
    .map(([key]) => key);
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
