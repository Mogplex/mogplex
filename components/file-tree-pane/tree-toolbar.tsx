"use client";

import { Plus, Refresh } from "iconoir-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface TreeToolbarProps {
  rootDisplayLabel: string;
  refreshing: boolean;
  onCreateFile: () => void;
  onCreateFolder: () => void;
  onRefresh: () => void;
}

/**
 * The tree's head: the mono root path, a menu for new files and folders at
 * the root, and refresh. Search opens by typing in the tree.
 */
export function TreeToolbar({
  rootDisplayLabel,
  refreshing,
  onCreateFile,
  onCreateFolder,
  onRefresh,
}: TreeToolbarProps) {
  return (
    <div className="file-tree-head">
      <span className="file-tree-root" title={rootDisplayLabel}>
        {rootDisplayLabel}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="file-tree-icon-btn"
            aria-label="New file or folder"
            title="New file or folder"
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onSelect={onCreateFile}>New file</DropdownMenuItem>
          <DropdownMenuItem onSelect={onCreateFolder}>
            New folder
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <button
        type="button"
        className="file-tree-icon-btn"
        onClick={onRefresh}
        title="Refresh files"
        aria-label="Refresh files"
      >
        <Refresh
          className={`size-4 ${refreshing ? "animate-spin" : ""}`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
