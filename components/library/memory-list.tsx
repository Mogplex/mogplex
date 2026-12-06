"use client";

import type { Memory, MemoryLane } from "./context-section-types";
import { LANE_INFO } from "./context-section-types";
import { MemoryCard } from "./memory-card";
import { SkeletonList } from "@/components/skeleton-list";

interface MemoryListProps {
  memories: Memory[];
  lane: MemoryLane;
  /** repo id → "owner/name" for the origin chip on each card. */
  repoLabels?: ReadonlyMap<string, string>;
  compact?: boolean;
  loading: boolean;
  memoriesError: Error | undefined;
  editingId: string | null;
  busyId: string | null;
  editingContent: string;
  onEditingContentChange: (value: string) => void;
  onStartEdit: (memory: Memory) => void;
  onSaveMemory: (id: string) => void;
  onCancelEdit: () => void;
  onDeleteMemory: (id: string) => void;
}

function repoLabelFor(
  memory: Memory,
  repoLabels?: ReadonlyMap<string, string>
): string | null {
  const repoId = memory.metadata?.repo_id;
  if (typeof repoId !== "string" || !repoId) return null;
  return repoLabels?.get(repoId) ?? null;
}

export function MemoryList({
  memories,
  lane,
  repoLabels,
  compact,
  loading,
  memoriesError,
  editingId,
  busyId,
  editingContent,
  onEditingContentChange,
  onStartEdit,
  onSaveMemory,
  onCancelEdit,
  onDeleteMemory,
}: MemoryListProps) {
  return (
    <div className="flex-1 overflow-auto">
      <div className="divide-y divide-[var(--line)] py-1">
        {loading && (
          <SkeletonList label="Loading memories" className={compact ? "p-2" : "p-3"} rowClassName="h-14 rounded-lg" />
        )}
        {memoriesError && (
          <div className="px-4 py-3 text-xs text-[var(--bad)]">
            {memoriesError.message}
          </div>
        )}
        {!loading && !memoriesError && memories.length === 0 && (
          <div className="flex min-h-28 items-center justify-center px-4 text-center text-xs text-[var(--text-3)]">
            No {LANE_INFO[lane].label.toLowerCase()} memories match these
            filters.
          </div>
        )}
        {memories.map((memory) => (
          <MemoryCard
            key={memory.id}
            memory={memory}
            repoLabel={repoLabelFor(memory, repoLabels)}
            compact={compact}
            isEditing={editingId === memory.id}
            isBusy={busyId === memory.id}
            editingContent={editingContent}
            onEditingContentChange={onEditingContentChange}
            onStartEdit={() => onStartEdit(memory)}
            onSave={() => onSaveMemory(memory.id)}
            onCancelEdit={onCancelEdit}
            onDelete={() => onDeleteMemory(memory.id)}
          />
        ))}
      </div>
    </div>
  );
}
