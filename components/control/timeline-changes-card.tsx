"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import type { ChangedFile } from "@/lib/control/changed-files";
import { changeLetter, changeTotals } from "@/lib/control/change-letter";

/** Rows shown before the card points to Review for the rest. */
const VISIBLE_ROWS = 6;

/**
 * The run's changed files inline in the timeline, as the board draws them:
 * "6 files changed +142 −38" with Review, then one 36px row per file.
 */
export function TimelineChangesCard({ files, onReview }: { files: ChangedFile[]; onReview: () => void }) {
  const totals = useMemo(() => changeTotals(files), [files]);
  const shown = files.slice(0, VISIBLE_ROWS);
  const more = files.length - shown.length;
  return (
    <section className="app-panel app-panel--flush control-changes-card" aria-label="Changed files" data-testid="timeline-changes">
      <div className="control-changes-card-head">
        <span className="control-changes-card-title">
          {files.length} {files.length === 1 ? "file" : "files"} changed
        </span>
        <span className="control-changes-card-stat">
          <span className="text-addg">+{totals.additions}</span>{" "}
          <span className="text-delr">−{totals.deletions}</span>
        </span>
        <Button type="button" variant="secondary" size="sm" className="ml-auto" onClick={onReview}>
          Review
        </Button>
      </div>
      <ul className="control-changes-card-rows">
        {shown.map((file) => {
          const letter = changeLetter(file);
          return (
            <li key={file.path} className="control-changes-card-row">
              <span className="control-changes-card-letter" data-letter={letter} aria-label={{ A: "Added", D: "Deleted", M: "Modified" }[letter]}>
                {letter}
              </span>
              <span className="control-changes-card-path" title={file.path}>{file.path}</span>
              <span className="control-changes-card-stat">
                <span className="text-addg">+{file.additions}</span>{" "}
                <span className="text-delr">−{file.deletions}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {more > 0 ? (
        <button type="button" className="control-changes-card-more" onClick={onReview}>
          {more} more {more === 1 ? "file" : "files"}
        </button>
      ) : null}
    </section>
  );
}
