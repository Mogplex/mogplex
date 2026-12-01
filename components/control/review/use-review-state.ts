"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SandboxChangedFile, SandboxChanges } from "@/lib/sandbox/changes";
import { parseUnifiedDiff } from "@/lib/review/hunks";
import {
  parseViewedMarks,
  reviewViewedStorageKey,
  serializeViewedMarks,
  staleViewedKeys,
  toggleViewed,
  type ViewedMarks,
} from "@/lib/review/viewed";

function readMarks(sessionId: string): ViewedMarks {
  try {
    return parseViewedMarks(
      window.localStorage.getItem(reviewViewedStorageKey(sessionId))
    );
  } catch {
    return {};
  }
}

function pruneStaleMarks() {
  try {
    const storage = window.localStorage;
    const entries: Array<[string, string | null]> = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key) entries.push([key, storage.getItem(key)]);
    }
    for (const key of staleViewedKeys(entries, Date.now())) {
      storage.removeItem(key);
    }
  } catch {
    // Storage can be blocked; pruning is best effort.
  }
}

/** Per-session "viewed" marks, kept in this browser's storage. */
export function useReviewViewed(sessionId: string) {
  const [marks, setMarks] = useState<ViewedMarks>(() => readMarks(sessionId));
  // Only write after the reviewer changes a mark, so opening a session
  // never creates a storage entry for it.
  const [edited, setEdited] = useState(false);
  useEffect(pruneStaleMarks, []);
  useEffect(() => {
    if (!edited) return;
    try {
      const key = reviewViewedStorageKey(sessionId);
      const value = serializeViewedMarks(marks, Date.now());
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch {
      // Storage can be full or blocked; the mark still holds for this view.
    }
  }, [edited, marks, sessionId]);
  const toggle = useCallback((file: SandboxChangedFile) => {
    setEdited(true);
    setMarks((current) => toggleViewed(current, file));
  }, []);
  return [marks, toggle] as const;
}

export type DiffLoadState = "loading" | "loaded" | "error";

type DiffEntry = { status: "loaded"; patch: string } | { status: "error" };

type DiffCache = {
  source: SandboxChanges | null;
  entries: Record<string, DiffEntry>;
};

/**
 * Loads the selected file's diff and parses it. Results, failures included,
 * are cached per file until the working tree is re-read, so a refresh
 * retries failed files and moving between files does not refetch.
 */
export function useReviewDiff(
  changes: SandboxChanges | null,
  path: string | null,
  loadDiff: (path: string) => Promise<string | null>
) {
  const [cache, setCache] = useState<DiffCache>({ source: null, entries: {} });
  const entry =
    path && cache.source === changes ? cache.entries[path] : undefined;
  const status: DiffLoadState = entry?.status ?? "loading";
  const store = useCallback(
    (key: string, next: DiffEntry | null) =>
      setCache((current) => {
        const entries =
          current.source === changes ? { ...current.entries } : {};
        if (next) entries[key] = next;
        else delete entries[key];
        return { source: changes, entries };
      }),
    [changes]
  );
  useEffect(() => {
    if (!changes || !path || entry) return;
    let active = true;
    // null means the request failed or a newer working-tree read replaced
    // it. Either way record an error the reviewer can retry; the next read
    // of the working tree clears it and loads again.
    void loadDiff(path)
      .catch(() => null)
      .then((result) => {
        if (!active) return;
        store(
          path,
          result === null
            ? { status: "error" }
            : { status: "loaded", patch: result }
        );
      });
    return () => {
      active = false;
    };
  }, [changes, path, entry, loadDiff, store]);
  const patch = entry?.status === "loaded" ? entry.patch : undefined;
  const file = useMemo(
    () => (patch ? (parseUnifiedDiff(patch)[0] ?? null) : null),
    [patch]
  );
  const retry = useCallback(() => {
    if (path) store(path, null);
  }, [path, store]);
  return { patch, file, status, retry };
}
