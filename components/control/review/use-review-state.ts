"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SandboxChangedFile, SandboxChanges } from "@/lib/sandbox/changes";
import { parseUnifiedDiff } from "@/lib/review/hunks";
import {
  parseViewedMarks,
  reviewViewedStorageKey,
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

/** Per-session "viewed" marks, kept in this browser's storage. */
export function useReviewViewed(sessionId: string) {
  const [marks, setMarks] = useState<ViewedMarks>(() => readMarks(sessionId));
  const toggle = useCallback(
    (file: SandboxChangedFile) =>
      setMarks((current) => {
        const next = toggleViewed(current, file);
        try {
          window.localStorage.setItem(
            reviewViewedStorageKey(sessionId),
            JSON.stringify(next)
          );
        } catch {
          // Storage can be full or blocked; the mark still holds for this view.
        }
        return next;
      }),
    [sessionId]
  );
  return [marks, toggle] as const;
}

type DiffCache = {
  source: SandboxChanges | null;
  patches: Record<string, string>;
};

/**
 * Loads the selected file's diff and parses it. Diffs are cached until the
 * working tree is re-read, so moving between files does not refetch.
 */
export function useReviewDiff(
  changes: SandboxChanges | null,
  path: string | null,
  loadDiff: (path: string) => Promise<string | null>
) {
  const [cache, setCache] = useState<DiffCache>({ source: null, patches: {} });
  const patch =
    path && cache.source === changes ? cache.patches[path] : undefined;
  useEffect(() => {
    if (!changes || !path || patch !== undefined) return;
    let active = true;
    void loadDiff(path).then((result) => {
      if (!active || result === null) return;
      setCache((current) => ({
        source: changes,
        patches: {
          ...(current.source === changes ? current.patches : {}),
          [path]: result,
        },
      }));
    });
    return () => {
      active = false;
    };
  }, [changes, path, patch, loadDiff]);
  const file = useMemo(
    () => (patch ? (parseUnifiedDiff(patch)[0] ?? null) : null),
    [patch]
  );
  return { patch, file };
}
