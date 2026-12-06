"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Collapse, Expand, NavArrowLeft, Xmark } from "iconoir-react";
import type { UIMessage } from "ai";
import type { Repo, SandboxRecord } from "@/lib/types";
import { usePanelWidth } from "@/hooks/use-panel-width";
import { useSandboxPresence } from "@/hooks/use-sandbox-presence";
import { lastUserMessageText } from "@/lib/agents/ui-message-text";
import { collectChangedFiles } from "@/lib/control/changed-files";
import { ChangedFilesBar } from "@/components/sandbox-changes/changed-files-bar";
import type { SandboxChangedFile } from "@/lib/sandbox/changes";
import { PaneErrorBoundary } from "@/components/pane-content/pane-error-boundary";
import { TaskFiles } from "./task-files";
import { TaskPreview } from "./task-preview";
import { TaskPlan } from "./plan/plan-panel";
import type { ControlSessionPlanController } from "./plan/use-control-session-plan";
import { TaskTerminal } from "./task-terminal";
import { ChangedFilesCard } from "./changed-files-card";
import { ReviewPanel } from "./review/review-panel";
import { ArtifactSidePanel } from "./artifact-side-panel";
import { collectControlArtifacts } from "./artifact-side-panel-model";
import { useDesktopLayout, type TaskTool, type useTaskTools } from "./use-task-tools";
import { TaskPhoneStrip, TaskToolTabs, TOOL_TITLES } from "./task-tool-tabs";
import { useWorkspaceTransition } from "./workspace-motion";
import { Button } from "@/components/ui/button";
import "./task-workspace.css";

export function TaskWorkspace({ sessionId, repo, sandbox, messages, terminalMessages, pending, tools, contextBar, navigation, lanes, menuSlot, sandboxes, worktrees, onSelectSandbox, onFeedback, onSendMessage, plan, children }: {
  sessionId: string;
  repo: Repo | null;
  sandbox: SandboxRecord | null;
  messages: UIMessage[];
  terminalMessages: UIMessage[];
  pending: boolean;
  tools: ReturnType<typeof useTaskTools>;
  /** Sandbox picker and worktree/sandbox views, shown in the terminal strip. */
  contextBar: ReactNode;
  /** Sessions sheet trigger for the phone view strip. */
  navigation?: ReactNode;
  /** The parallel-lane chip for the phone view strip. */
  lanes?: ReactNode;
  /** Hands the phone strip's menu slot to the session head (see ControlPhoneMenu). */
  menuSlot?: (element: HTMLElement | null) => void;
  sandboxes: ReactNode;
  worktrees: ReactNode;
  onSelectSandbox: (id: string) => void;
  onFeedback: (text: string) => void;
  /** Sends text to the agent; without it, review comments go to the composer. */
  onSendMessage?: (text: string) => Promise<boolean>;
  /** Live session plan; absent for recorded runs, whose plan is read-only. */
  plan?: ControlSessionPlanController;
  children: ReactNode;
}) {
  const { width, resizing, panelRef, resizerProps } = usePanelWidth({ storageKey: "mogplex.control.tools.width", defaultWidth: 420, minWidth: 320, maxWidth: 1000, handle: "left" });
  const transition = useWorkspaceTransition(resizing);
  // Closing a pane by any path (its buttons, a shortcut, the environment
  // tabs, starting a chat) can remove the control that had focus; hand focus
  // to what reopens the pane, unless it already sits on something visible.
  const lastOpen = useRef({ tool: tools.tool, drawer: tools.drawer });
  useEffect(() => {
    const previous = lastOpen.current;
    lastOpen.current = { tool: tools.tool, drawer: tools.drawer };
    const selector = previous.tool && !tools.tool ? "[data-task-tools-toggle], .task-phone-views [aria-pressed]"
      : previous.drawer && !tools.drawer ? "[data-terminal-toggle], .task-phone-views [aria-pressed]" : null;
    if (!selector) return;
    const active = document.activeElement;
    // The closed pane turns inert while it animates out, so focus left inside it counts as lost.
    if (active instanceof HTMLElement && active !== document.body && active.getClientRects().length > 0 && !active.closest("[inert]")) return;
    const visible = [...document.querySelectorAll<HTMLElement>(selector)].find(element => element.getClientRects().length > 0);
    visible?.focus();
  }, [tools.tool, tools.drawer]);
  const closeTool = tools.closeTool;
  const closeDrawer = tools.closeDrawer;
  const [refreshToken, refresh] = useReducer(value => value + 1, 0);
  const wasPending = useRef(pending);
  useEffect(() => { if (wasPending.current && !pending) refresh(); wasPending.current = pending; }, [pending]);
  const changed = useMemo(() => collectChangedFiles(messages), [messages]);
  // A running sandbox reports its live working tree; otherwise count what the transcript changed.
  const [liveChanges, setLiveChanges] = useState<{ sandboxId: string; files: SandboxChangedFile[] } | null>(null);
  const liveSandboxId = sandbox?.id;
  const reportFiles = useCallback((files: SandboxChangedFile[]) => { if (liveSandboxId) setLiveChanges({ sandboxId: liveSandboxId, files }); }, [liveSandboxId]);
  const artifacts = useMemo(() => collectControlArtifacts(messages), [messages]);
  const artifactKey = artifacts.map(artifact => artifact.id).join("|");
  const seenArtifacts = useRef<Record<string, string>>({});
  const { openTool, tool: selectedTool } = tools;
  useEffect(() => {
    if (!artifactKey || seenArtifacts.current[sessionId] === artifactKey) return;
    seenArtifacts.current[sessionId] = artifactKey;
    if (!tools.chosen || !selectedTool) openTool("artifacts");
  }, [artifactKey, sessionId, selectedTool, openTool, tools.chosen]);
  const desktop = useDesktopLayout();
  const running = sandbox?.runtime_summary.status === "running";
  const liveFiles = running && liveChanges?.sandboxId === sandbox?.id ? liveChanges.files : null;
  const changedCount = liveFiles ? liveFiles.length : changed.length;
  // Expanded on Files, the panel is the board's three columns: tree, editor, preview.
  // The three-column layout is desktop only, as is the grid that draws it.
  const split = desktop && tools.expanded === "tools" && tools.tool === "files";
  // Changes stays mounted so the Changes tab and the phone strip can show its count.
  const withChanges: TaskTool[] = running && !tools.openedTools.includes("changes") ? [...tools.openedTools, "changes"] : tools.openedTools;
  // The split always has its docked preview, however the panel got expanded on Files.
  const mountedTools: TaskTool[] = split && !withChanges.includes("preview") ? [...withChanges, "preview"] : withChanges;
  const previewMounted = mountedTools.includes("preview");
  const sandboxRecordId = sandbox?.id;
  const interactivePresence = useMemo(() => running && sandboxRecordId && (previewMounted || tools.terminalOpened)
    ? [{ sandboxRecordId, sessionId }] : [], [running, sandboxRecordId, sessionId, previewMounted, tools.terminalOpened]);
  useSandboxPresence(interactivePresence);
  const previewUrl = sandbox?.runtime_summary.preview_url ?? undefined;
  const defaultCommitMessage = lastUserMessageText(messages).split("\n")[0]?.slice(0, 72) ?? "";
  const inactiveMessage = !repo ? "Connect a repository to use its workspace tools." : sandbox ? "Resume this sandbox in Preview to access its files." : "Start or select a sandbox to access its files.";
  const panel = (tool: TaskTool) => {
    switch (tool) {
      case "preview": return sandbox ? <TaskPreview key={sandbox.id} activeRepo={repo} sandboxId={sandbox.id} sandboxRecordId={sandbox.id} previewUrl={previewUrl} onSandboxChange={onSelectSandbox} onFeedback={onFeedback} /> : <div className="space-y-3 p-4 text-sm text-muted-foreground">
        <p>{repo ? "Select a sandbox for this task to open its preview." : "Connect a repository to use its workspace tools."}</p>
        {repo && <Button type="button" variant="secondary" onClick={() => tools.openTool("sandboxes")}>Choose sandbox</Button>}
      </div>;
      case "files": return running && sandbox ? <TaskFiles key={sandbox.id} sandboxId={sandbox.id} rootLabel={sandbox.root_directory ?? repo?.root_directory ?? "/"} split={split} changes={liveFiles} /> : <p className="p-4 text-sm text-muted-foreground">{inactiveMessage}</p>;
      case "changes": return <div className="min-h-0 flex-1 overflow-auto">
        {running && sandbox ? <ChangedFilesBar sandboxId={sandbox.id} disabled={pending} refreshToken={refreshToken} defaultCommitMessage={defaultCommitMessage} presentation="panel" onReview={() => tools.openTool("review")} onFilesChange={reportFiles} /> : changed.length ? <ChangedFilesCard messages={messages} /> : <p className="p-4 text-sm text-muted-foreground">{sandbox ? "Resume the sandbox to inspect its working changes." : "No changes recorded for this task yet."}</p>}
      </div>;
      case "review": return running && sandbox ? <ReviewPanel sessionId={sessionId} sandboxId={sandbox.id} pending={pending} refreshToken={refreshToken} defaultCommitMessage={defaultCommitMessage}
        sendMode={onSendMessage ? "send" : "draft"} onSendComments={onSendMessage ?? (async text => { onFeedback(text); return true; })} /> : <p className="p-4 text-sm text-muted-foreground">{sandbox ? "Resume the sandbox to review its working changes." : "Start or select a sandbox to review its changes."}</p>;
      case "plan": return <TaskPlan messages={messages} controller={plan} />;
      case "artifacts": return <ArtifactSidePanel messages={messages} />;
      case "sandboxes": return sandboxes;
      case "worktrees": return worktrees;
    }
  };
  return <div className="task-workspace flex min-h-0 flex-1 flex-col" data-tool-open={Boolean(tools.tool)} data-drawer-open={Boolean(tools.drawer)} data-expanded-pane={tools.expanded ?? undefined}
    onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented && tools.expanded) { event.preventDefault(); tools.restoreSize(); } }}>
    <TaskPhoneStrip tools={tools} navigation={navigation} lanes={lanes} changedCount={changedCount} menuSlot={menuSlot} />
    <div className="task-workspace-body relative flex min-h-0 flex-1 flex-col overflow-hidden">
    <div className="task-workspace-main relative flex min-h-0 flex-1 overflow-hidden">
      <motion.div layout layoutDependency={`${tools.tool}:${tools.drawer}:${tools.expanded}`} className="task-conversation flex min-h-0 min-w-0 flex-1 flex-col"><motion.div layout="position" className="flex min-h-0 flex-1 flex-col">{children}</motion.div></motion.div>
      <div aria-hidden="true" className="task-tools-space shrink-0" style={{ width: tools.tool ? width : 0 }} />
      <motion.aside ref={panelRef} layout={!resizing} layoutDependency={tools.expanded} transition={transition} initial={false} aria-label="Task tools" aria-hidden={!tools.tool} inert={!tools.tool}
        animate={{ x: tools.tool ? 0 : "100%", opacity: tools.tool ? 1 : 0, visibility: "visible", transitionEnd: { visibility: tools.tool ? "visible" : "hidden" } }}
        className="task-tools absolute inset-y-0 right-0 z-10 flex min-h-0 flex-col" style={{ width }}>
        <motion.div layout="position" className="flex min-h-0 flex-1 flex-col">
        <div {...resizerProps} aria-label="Resize task tools" className="task-tools-resizer absolute inset-y-0 -left-1 z-30 w-2 cursor-col-resize touch-none focus-visible:bg-primary/20" />
        <div className="task-tools-head">
          <button type="button" aria-label="Back to chat" title="Back to the conversation" onClick={closeTool} className="control-icon-btn task-tools-back"><NavArrowLeft className="size-4" aria-hidden="true" /></button>
          <span className="task-tools-title">{tools.tool ? TOOL_TITLES[tools.tool] : "Task tools"}</span>
          <TaskToolTabs tools={tools} counts={{ changes: changedCount, artifacts: artifacts.length }} />
          <button type="button" aria-label={tools.expanded === "tools" ? "Restore task tools size" : "Expand task tools"} title={tools.expanded === "tools" ? "Restore split view" : "Expand panel"} onClick={() => tools.toggleExpanded("tools")} className="control-icon-btn task-expand">{tools.expanded === "tools" ? <Collapse className="size-4" aria-hidden="true" /> : <Expand className="size-4" aria-hidden="true" />}</button>
          <button type="button" aria-label="Close task tools" title="Close panel" onClick={closeTool} className="control-icon-btn task-tools-close"><Xmark className="size-4" aria-hidden="true" /></button>
        </div>
        {!desktop && (tools.tool === "sandboxes" || tools.tool === "worktrees") ? <div className="task-tools-env">{contextBar}</div> : null}
        <div className="task-tools-body" data-split={split || undefined}>
          {mountedTools.map(tool => <div key={`${sessionId}:${tool}`} data-task-pane={tool} className="min-h-0 flex-1 flex-col overflow-auto" style={{ display: tools.tool === tool ? "flex" : "none" }}>
            <PaneErrorBoundary paneName={TOOL_TITLES[tool]}>{panel(tool)}</PaneErrorBoundary>
          </div>)}
        </div>
        </motion.div>
      </motion.aside>
    </div>
    <TaskTerminal sessionId={sessionId} sandbox={sandbox} messages={terminalMessages} tools={tools} environment={desktop ? contextBar : null} onClose={closeDrawer} />
    </div>
  </div>;
}
