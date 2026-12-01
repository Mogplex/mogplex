"use client";

import type { SandboxChangedFile } from "@/lib/sandbox/changes";
import { Counts, STATUS_GLYPH } from "@/components/sandbox-changes/changed-files-bar";

const STATUS_LABEL: Record<SandboxChangedFile["status"], string> = {
  modified: "Modified",
  added: "Added",
  deleted: "Deleted",
  renamed: "Renamed",
  untracked: "New, untracked",
};

/** Changed files with status, line counts, and a "viewed" checkbox each. */
export function ReviewFileList({
  files,
  selectedPath,
  isViewed,
  onSelect,
  onToggleViewed,
}: {
  files: SandboxChangedFile[];
  selectedPath: string | null;
  isViewed: (file: SandboxChangedFile) => boolean;
  onSelect: (path: string) => void;
  onToggleViewed: (file: SandboxChangedFile) => void;
}) {
  return (
    <ul aria-label="Changed files" className="min-h-0 overflow-y-auto py-1 text-[11px]">
      {files.map((file) => {
        const selected = file.path === selectedPath;
        const viewed = isViewed(file);
        const name = file.path.split("/").pop() ?? file.path;
        const directory = file.path.slice(0, file.path.length - name.length);
        return (
          <li
            key={file.path}
            data-testid={`review-file-${file.path}`}
            className={`flex items-center gap-2 px-2 py-1 ${selected ? "bg-muted" : "hover:bg-muted/40"}`}
          >
            <input
              type="checkbox"
              className="size-3.5 shrink-0 accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Viewed ${file.path}`}
              checked={viewed}
              onChange={() => onToggleViewed(file)}
            />
            <span
              className="w-3 shrink-0 font-mono text-muted-foreground"
              title={STATUS_LABEL[file.status]}
            >
              <span aria-hidden="true">{STATUS_GLYPH[file.status]}</span>
              <span className="sr-only">{STATUS_LABEL[file.status]}</span>
            </span>
            <button
              type="button"
              aria-current={selected ? "true" : undefined}
              title={file.previousPath ? `${file.previousPath} → ${file.path}` : file.path}
              className={`min-w-0 flex-1 truncate rounded-sm text-left font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${viewed ? "text-muted-foreground" : ""}`}
              onClick={() => onSelect(file.path)}
            >
              <span className="text-muted-foreground">{directory}</span>
              {name}
            </button>
            <Counts additions={file.additions} deletions={file.deletions} />
          </li>
        );
      })}
    </ul>
  );
}
