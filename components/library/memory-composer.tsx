"use client";

import { Plus } from "iconoir-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { MemoryLane, MemoryResourceScope } from "./context-section-types";
import { LANE_INFO, SCOPE_LABELS } from "./context-section-types";

/** The lane panel's own surface, so rows scrolling under the pinned composer stay hidden. */
const PANEL_SURFACE = {
  background: "linear-gradient(var(--card-wash), var(--card-wash)), var(--card-bg)",
};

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
  if (compact) {
    return (
      <div className="border-t border-[var(--line)] p-2">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="ui-label">Add to {LANE_INFO[lane].label}</div>
          <div className="text-muted-foreground text-[11px]">
            Saves as {SCOPE_LABELS[writeScope]}
          </div>
        </div>
        <textarea
          value={newContent}
          onChange={(event) => onNewContentChange(event.target.value)}
          placeholder={`Add ${LANE_INFO[lane].label.toLowerCase()} memory...`}
          rows={2}
          className="border-border bg-input text-foreground w-full resize-none rounded border px-2 py-1.5 text-xs outline-none"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="text-muted-foreground min-w-0 truncate text-[11px]">
            {query ? `Filtered by "${query}"` : LANE_INFO[lane].desc}
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={onAdd}
            className="border-border bg-secondary hover:bg-primary hover:text-primary-foreground inline-flex shrink-0 items-center gap-1 rounded border px-2 py-1.5 text-[11px] text-foreground disabled:opacity-50"
          >
            <Plus className="size-3.5" />
            Add
          </button>
        </div>
      </div>
    );
  }

  // Pinned to the foot of the lane panel while the page scrolls the list.
  return (
    <div
      data-testid="memory-composer"
      style={PANEL_SURFACE}
      className="sticky bottom-[-1px] z-[2] flex flex-col gap-2 rounded-b-[10px] border-t border-[var(--line)] px-4 py-3"
    >
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-medium text-[var(--text-1)]">
          Add to {LANE_INFO[lane].label}
        </span>
        <span className="ml-auto text-xs text-[var(--text-3)]">
          Saves as {SCOPE_LABELS[writeScope]}
        </span>
      </div>
      <Textarea
        value={newContent}
        onChange={(event) => onNewContentChange(event.target.value)}
        placeholder={`Add ${LANE_INFO[lane].label.toLowerCase()} memory…`}
        aria-label={`Add to ${LANE_INFO[lane].label}`}
        rows={2}
        className="min-h-[52px] resize-none max-lg:min-h-10"
      />
      <div className="flex items-center gap-2">
        <span className="hidden min-w-0 truncate text-xs text-[var(--text-3)] lg:inline">
          {query ? `Filtered by "${query}"` : LANE_INFO[lane].hint}
        </span>
        <Button type="button" size="sm" disabled={creating} onClick={onAdd} className="ml-auto">
          <Plus aria-hidden="true" />
          Add
        </Button>
      </div>
    </div>
  );
}
