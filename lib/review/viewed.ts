/**
 * "Viewed" marks for the review surface. A mark records the file's change
 * fingerprint, so a file the agent edits again after review reads as
 * unviewed. Stored per session in browser storage, which is untrusted input.
 */
import type { SandboxChangedFile } from "@/lib/sandbox/changes";

export type ViewedMarks = Record<string, string>;

const STORAGE_PREFIX = "mogplex.control.review.viewed.";

/**
 * Marks are a per-browser convenience. A session's marks are dropped from
 * storage after this long without a change, so the browser does not keep
 * one entry per session ever reviewed.
 */
export const VIEWED_MARKS_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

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

type StoredRecord = { updatedAt: number; marks: ViewedMarks };

function parseRecord(raw: string | null): StoredRecord | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { updatedAt, marks } = value as Record<string, unknown>;
  if (typeof updatedAt !== "number" || !Number.isFinite(updatedAt)) return null;
  if (!marks || typeof marks !== "object" || Array.isArray(marks)) return null;
  const narrowed: ViewedMarks = {};
  for (const [path, fingerprint] of Object.entries(marks)) {
    if (typeof fingerprint === "string") narrowed[path] = fingerprint;
  }
  return { updatedAt, marks: narrowed };
}

/** Narrows stored JSON to path → fingerprint pairs, dropping anything else. */
export function parseViewedMarks(raw: string | null): ViewedMarks {
  return parseRecord(raw)?.marks ?? {};
}

/** The stored form of a session's marks; null means remove the entry. */
export function serializeViewedMarks(
  marks: ViewedMarks,
  now: number
): string | null {
  if (Object.keys(marks).length === 0) return null;
  return JSON.stringify({ updatedAt: now, marks } satisfies StoredRecord);
}

/**
 * Storage keys holding review marks that are unreadable or older than the
 * retention window. Other keys are never returned.
 */
export function staleViewedKeys(
  entries: Array<[key: string, raw: string | null]>,
  now: number
): string[] {
  return entries
    .filter(([key, raw]) => {
      if (!key.startsWith(STORAGE_PREFIX)) return false;
      const record = parseRecord(raw);
      return !record || now - record.updatedAt > VIEWED_MARKS_RETENTION_MS;
    })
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
