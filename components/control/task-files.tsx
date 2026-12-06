"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { NavArrowLeft } from "iconoir-react";
import type { SandboxChangedFile } from "@/lib/sandbox/changes";
import { describeFileChange } from "@/lib/control/file-change-label";

import "./task-files.css";

const FileTreePane = dynamic(() => import("@/components/file-tree-pane").then(module => module.FileTreePane), { ssr: false });
const MonacoPane = dynamic(() => import("@/components/monaco-pane").then(module => module.MonacoPane), { ssr: false });

/**
 * The sandbox's files, read only. In the 420px panel and on a phone the tree
 * gives way to the editor; expanded (`split`) they sit side by side, as the
 * first two of the board's three columns.
 */
export function TaskFiles({ sandboxId, rootLabel, split = false, changes = null }: {
  sandboxId: string;
  rootLabel: string;
  split?: boolean;
  /** The running sandbox's changed files, for the editor head's summary. */
  changes?: SandboxChangedFile[] | null;
}) {
  const [path, setPath] = useState<string | null>(null);
  const change = path ? describeFileChange(changes?.find(file => file.path === path)) : null;
  return <div className="task-files" data-split={split || undefined}>
    <div className="task-files-tree" hidden={!split && Boolean(path)}>
      <FileTreePane sandboxId={sandboxId} rootLabel={rootLabel} activeFilePath={path} changes={changes} onOpenFile={setPath}
        onRetargetFilePath={(from, to) => setPath(current => current === from || current?.startsWith(`${from}/`) ? `${to}${current.slice(from.length)}` : current)}
        onClearFilePath={target => setPath(current => current === target || current?.startsWith(`${target}/`) ? null : current)} />
    </div>
    {path ? <div className="task-files-editor">
      <div className="task-files-head">
        {split ? null : <button type="button" aria-label="Back to files" onClick={() => setPath(null)} className="control-icon-btn"><NavArrowLeft className="size-4" aria-hidden="true" /></button>}
        <span className="task-files-path" title={path}>{path}</span>
        {change ? <span className="task-files-meta">{change}</span> : null}
        <span className="task-files-meta">Read only</span>
      </div>
      <div className="min-h-0 flex-1"><MonacoPane key={path} sandboxId={sandboxId} filePath={path} readOnly hidePath /></div>
    </div> : split ? <p className="task-files-empty">Select a file to view it.</p> : null}
  </div>;
}
