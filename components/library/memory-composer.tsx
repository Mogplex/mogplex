"use client";

import { Plus } from "iconoir-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { MemoryLane, MemoryResourceScope } from "./context-section-types";
import { LANE_INFO, SCOPE_LABELS } from "./context-section-types";

interface MemoryComposerProps {
  lane: MemoryLane;
  writeScope: Exclude<MemoryResourceScope, "all">;
  query: string;
  newContent: string;
  onNewContentChange: (value: string) => void;
  creating: boolean;
  onAdd: () => void;
  compact?: boolean;
}

export function MemoryComposer({
  lane,
  writeScope,
  query,
  newContent,
  onNewContentChange,
  creating,
  onAdd,
  compact,
}: MemoryComposerProps) {
  return (
    <div className={cn("border-t border-[var(--line)]", compact ? "p-2" : "p-3")}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className={compact ? "ui-label" : "text-sm font-medium text-[var(--text-1)]"}>
          Add to {LANE_INFO[lane].label}
        </div>
        <div className={compact ? "text-muted-foreground text-[11px]" : "app-meta"}>
          Saves as {SCOPE_LABELS[writeScope]}
        </div>
      </div>
      {compact ? (
        <textarea
          value={newContent}
          onChange={(event) => onNewContentChange(event.target.value)}
          placeholder={`Add ${LANE_INFO[lane].label.toLowerCase()} memory...`}
          rows={2}
          className="border-border bg-input text-foreground w-full resize-none rounded border px-2 py-1.5 text-xs outline-none"
        />
      ) : (
        <Textarea
          value={newContent}
          onChange={(event) => onNewContentChange(event.target.value)}
          placeholder={`Add ${LANE_INFO[lane].label.toLowerCase()} memory...`}
          aria-label={`Add to ${LANE_INFO[lane].label}`}
          rows={3}
          className="resize-none"
        />
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className={cn("min-w-0 truncate", compact ? "text-muted-foreground text-[11px]" : "app-meta")}>
          {query ? `Filtered by "${query}"` : LANE_INFO[lane].desc}
        </div>
        {compact ? (
          <button
            type="button"
            disabled={creating}
            onClick={onAdd}
            className="border-border bg-secondary hover:bg-primary hover:text-primary-foreground inline-flex shrink-0 items-center gap-1 rounded border px-2 py-1.5 text-[11px] text-foreground disabled:opacity-50"
          >
            <Plus className="size-3.5" />
            Add
          </button>
        ) : (
          <Button type="button" size="sm" disabled={creating} onClick={onAdd}>
            <Plus aria-hidden="true" />
            Add
          </Button>
        )}
      </div>
    </div>
  );
}
