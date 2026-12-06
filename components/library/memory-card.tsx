"use client";

import { useState } from "react";
import { Check, EditPencil, Xmark } from "iconoir-react";
import { Chip } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatMemoryDay } from "@/lib/memories-format";
import { cn } from "@/lib/utils";
import type { Memory } from "./context-section-types";
import { describeMemoryOrigin } from "./context-section-utils";

/** Content longer than this collapses behind a "Show more" toggle. */
export const MEMORY_CARD_COLLAPSE_CHARS = 480;

interface MemoryCardProps {
  memory: Memory;
  repoLabel?: string | null;
  compact?: boolean;
  isEditing: boolean;
  isBusy: boolean;
  editingContent: string;
  onEditingContentChange: (value: string) => void;
  onStartEdit: () => void;
  onSave: () => void;
  onCancelEdit: () => void;
  onDelete: () => void;
}

const ROW_CLASS = "flex items-start gap-3 py-3 pr-2 pl-4 max-lg:pr-1 max-lg:pl-3.5";

/**
 * One memory as a hairline-separated row: the sentence, a meta line with the
 * day and the repo and origin chips, and edit and delete icons at the end.
 * Editing swaps the sentence for a textarea in place.
 */
export function MemoryCard({
  memory,
  repoLabel,
  compact,
  isEditing,
  isBusy,
  editingContent,
  onEditingContentChange,
  onStartEdit,
  onSave,
  onCancelEdit,
  onDelete,
}: MemoryCardProps) {
  const [expanded, setExpanded] = useState(false);
  const origin = describeMemoryOrigin(memory);
  const isLong = memory.content.length > MEMORY_CARD_COLLAPSE_CHARS;
  const shownContent =
    isLong && !expanded
      ? `${memory.content.slice(0, MEMORY_CARD_COLLAPSE_CHARS).trimEnd()}…`
      : memory.content;
  const changedAt = memory.updated_at || memory.created_at;

  if (isEditing) {
    return (
      <div className={cn(ROW_CLASS, "flex-col items-stretch gap-2")}>
        <Textarea
          value={editingContent}
          onChange={(event) => onEditingContentChange(event.target.value)}
          aria-label="Edit memory"
          rows={compact ? 4 : 3}
          className="resize-none text-[13px]"
        />
        <div className="flex items-center justify-end gap-1.5">
          <Button type="button" size="sm" variant="secondary" disabled={isBusy} onClick={onCancelEdit}>
            Cancel
          </Button>
          <Button type="button" size="sm" disabled={isBusy} onClick={onSave}>
            <Check aria-hidden="true" />
            Save
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={ROW_CLASS} data-testid="memory-card">
      <div className="min-w-0 max-w-[760px] flex-1">
        <p className="m-0 whitespace-pre-wrap break-words text-[13px] leading-5 text-[var(--text-2)]">
          {shownContent}
        </p>
        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="mt-1 text-xs text-[var(--text-3)] underline-offset-2 hover:text-[var(--text-1)] hover:underline"
          >
            {expanded ? "Show less" : "Show more"}
          </button>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-3)]">
          <time dateTime={changedAt} title={new Date(changedAt).toLocaleString()} className="mr-1 tabular-nums">
            {formatMemoryDay(changedAt)}
          </time>
          {repoLabel ? <Chip>{repoLabel}</Chip> : null}
          {origin ? <Chip>{origin}</Chip> : null}
        </div>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Edit memory"
          title="Edit memory"
          disabled={isBusy}
          onClick={onStartEdit}
          className="rounded-md text-[var(--text-3)] hover:text-[var(--text-1)]"
        >
          <EditPencil aria-hidden="true" className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Delete memory"
          title="Delete memory"
          disabled={isBusy}
          onClick={onDelete}
          className="rounded-md text-[var(--text-3)] hover:text-[var(--text-1)]"
        >
          <Xmark aria-hidden="true" className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
