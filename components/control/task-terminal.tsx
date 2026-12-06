"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { motion } from "motion/react";
import dynamic from "next/dynamic";
import { Collapse, Expand, NavArrowDown, NavArrowLeft, NavArrowUp } from "iconoir-react";
import type { UIMessage } from "ai";
import type { SandboxRecord } from "@/lib/types";
import { useSandboxStore } from "@/hooks/use-sandbox";
import { useTerminalSessionsStore } from "@/hooks/use-terminal-sessions";
import { XTermPane } from "@/components/xterm-pane";
import { buildCommandsTabEntries, summarizeCommands } from "@/lib/control/commands-tab";
import { TerminalActivity } from "./terminal-activity";
import { useLiveOperatorCommands } from "./use-operator-commands";
import type { useTaskTools, TaskDrawer } from "./use-task-tools";

const TerminalSession = dynamic(() => import("@/components/terminal-session").then(module => module.TerminalSession), { ssr: false });
const TABS: Array<{ id: TaskDrawer; label: string }> = [{ id: "commands", label: "Commands" }, { id: "terminal", label: "Terminal" }, { id: "logs", label: "Logs" }];

function TaskShell({ sessionId, sandbox }: { sessionId: string; sandbox: SandboxRecord }) {
  const paneId = `control-${sessionId}-${sandbox.id}`;
  const clearSession = useTerminalSessionsStore(state => state.clearSession);
  useEffect(() => () => clearSession(paneId), [clearSession, paneId]);
  return <>
    <XTermPane paneId={paneId} sandboxId={sandbox.id} repoId={sandbox.repo_id} terminalSessionKey={paneId} showAgentCommands={false} />
    <TerminalSession paneId={paneId} />
  </>;
}

type Tools = ReturnType<typeof useTaskTools>;

/**
 * The Commands / Terminal / Logs tabs. In the open drawer's head they are a
 * tablist with arrow-key movement; in the closed strip they are plain buttons
 * that open the drawer on that view.
 */
function TerminalTabs({ tools, commandCount, onOpen }: { tools: Tools; commandCount: number; onOpen: (drawer: TaskDrawer) => void }) {
  const label = (tab: (typeof TABS)[number]) => <>{tab.label}{tab.id === "commands" && commandCount > 0 ? <span className="app-count">{commandCount}</span> : null}</>;
  if (!tools.drawer) return <div role="group" aria-label="Terminal views" className="task-terminal-tabs">
    {TABS.map(tab => <button key={tab.id} type="button" onClick={() => onOpen(tab.id)} className="control-tool-tab">{label(tab)}</button>)}
  </div>;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = TABS.findIndex(tab => tab.id === tools.drawer);
    const next = event.key === "Home" ? 0 : event.key === "End" ? TABS.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
    tools.openDrawer(TABS[next].id);
    event.currentTarget.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  };
  return <div role="tablist" aria-label="Terminal views" className="task-terminal-tabs" onKeyDown={onKeyDown}>
    {TABS.map(tab => {
      const selected = tools.drawer === tab.id;
      return <button key={tab.id} type="button" role="tab" id={`task-drawer-${tab.id}`} aria-controls={`task-output-${tab.id}`} aria-selected={selected} tabIndex={selected ? 0 : -1} onClick={() => tools.openDrawer(tab.id)} className="control-tool-tab">{label(tab)}</button>;
    })}
  </div>;
}

/**
 * Commands, terminal and logs for the task. Closed, it is a 36px strip at the
 * foot of the workspace with the last command's summary; open, a resizable
 * drawer whose head carries the same tabs. Below 1024 the strip hides and the
 * drawer is a full-screen view entered from the phone view strip.
 */
export function TaskTerminal({ sessionId, sandbox, messages, tools, environment, onClose }: {
  sessionId: string; sandbox: SandboxRecord | null; messages: UIMessage[]; tools: Tools; environment?: ReactNode; onClose: () => void;
}) {
  const [height, setHeight] = useState(240);
  const regionRef = useRef<HTMLElement | null>(null);
  const drag = useRef<{ pointer: number; bottom: number } | null>(null);
  const liveCommands = useLiveOperatorCommands(sessionId);
  const summary = useMemo(() => summarizeCommands(buildCommandsTabEntries(messages, liveCommands)), [messages, liveCommands]);
  const logs = useSandboxStore(state => sandbox ? state.getLaunchLogs(sandbox.repo_id, { sandboxId: sandbox.id }) : undefined);
  const clamp = (next: number) => Math.max(120, Math.min(window.innerHeight * 0.65, next));
  // A view opened from the closed strip unmounts the button that had focus; hand focus to its tab.
  const focusTab = useRef<TaskDrawer | null>(null);
  const openFromStrip = (drawer: TaskDrawer) => { focusTab.current = drawer; tools.openDrawer(drawer); };
  useEffect(() => {
    const target = focusTab.current;
    if (!target || tools.drawer !== target) return;
    focusTab.current = null;
    // The drawer turns visible when its reveal starts, a frame after this commit.
    const frame = requestAnimationFrame(() => document.getElementById(`task-drawer-${target}`)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [tools.drawer]);
  const lastCommand = summary.last ? <span className="task-terminal-summary" title={summary.last}>{summary.last}</span> : <span className="task-terminal-summary" />;
  return <>
    {tools.drawer ? null : <div className="task-terminal-strip">
      <TerminalTabs tools={tools} commandCount={summary.count} onOpen={openFromStrip} />
      <div className="task-terminal-env">{environment}</div>
      {lastCommand}
      <button type="button" data-terminal-toggle aria-label="Open terminal" aria-expanded="false" title="Open terminal" onClick={tools.toggleDrawer} className="control-icon-btn"><NavArrowUp className="size-4" aria-hidden="true" /></button>
    </div>}
    <div aria-hidden="true" className="task-terminal-space shrink-0" style={{ height: tools.drawer ? height : 0 }} />
    <motion.section ref={regionRef} layout layoutDependency={tools.expanded} initial={false} aria-label="Task terminal" aria-hidden={!tools.drawer} inert={!tools.drawer}
      animate={{ y: tools.drawer ? 0 : "100%", opacity: tools.drawer ? 1 : 0, visibility: "visible", transitionEnd: { visibility: tools.drawer ? "visible" : "hidden" } }}
      className="task-terminal absolute inset-x-0 bottom-0 z-20 flex" style={{ height }}>
    <motion.div layout="position" className="flex min-h-0 flex-1 flex-col">
    <div role="separator" aria-label="Resize terminal" aria-orientation="horizontal" aria-valuemin={120} aria-valuenow={Math.round(height)} tabIndex={0}
      className="absolute inset-x-0 -top-1 z-20 h-2 cursor-row-resize touch-none focus-visible:bg-primary/20"
      onPointerDown={event => { drag.current = { pointer: event.pointerId, bottom: regionRef.current?.getBoundingClientRect().bottom ?? 0 }; event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={event => { if (drag.current?.pointer === event.pointerId) setHeight(clamp(drag.current.bottom - event.clientY)); }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      onKeyDown={event => { if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); setHeight(current => clamp(current + (event.key === "ArrowUp" ? 24 : -24))); } }} />
    <div className="task-terminal-head">
      <button type="button" aria-label="Back to chat" title="Back to the conversation" onClick={onClose} className="control-icon-btn task-terminal-back"><NavArrowLeft className="size-4" aria-hidden="true" /></button>
      {tools.drawer ? <TerminalTabs tools={tools} commandCount={summary.count} onOpen={tools.openDrawer} /> : null}
      {tools.drawer ? <div className="task-terminal-env">{environment}</div> : null}
      {lastCommand}
      <button type="button" aria-label={tools.expanded === "terminal" ? "Restore terminal size" : "Expand terminal"} title={tools.expanded === "terminal" ? "Restore split view" : "Expand terminal"} onClick={() => tools.toggleExpanded("terminal")} className="control-icon-btn task-expand">{tools.expanded === "terminal" ? <Collapse className="size-4" aria-hidden="true" /> : <Expand className="size-4" aria-hidden="true" />}</button>
      <button type="button" aria-label="Close terminal" aria-expanded="true" title="Close terminal" onClick={onClose} className="control-icon-btn task-terminal-close"><NavArrowDown className="size-4" aria-hidden="true" /></button>
    </div>
    <div role="tabpanel" id="task-output-commands" aria-labelledby="task-drawer-commands" className="min-h-0 flex-1 overflow-auto" hidden={tools.drawer !== "commands"}>
      <TerminalActivity messages={messages} live={liveCommands} />
    </div>
    <div role="tabpanel" id="task-output-terminal" aria-labelledby="task-drawer-terminal" className="min-h-0 flex-1 overflow-hidden" hidden={tools.drawer !== "terminal"}>
      {sandbox && tools.terminalOpened ? <TaskShell key={`${sessionId}-${sandbox.id}`} sessionId={sessionId} sandbox={sandbox} /> : <p className="p-4 text-sm text-muted-foreground">Select a sandbox to open its terminal.</p>}
    </div>
    <div role="tabpanel" id="task-output-logs" aria-labelledby="task-drawer-logs" className="min-h-0 flex-1 overflow-auto" hidden={tools.drawer !== "logs"}>
      <pre className="whitespace-pre-wrap break-words p-4 font-mono text-xs text-muted-foreground">{logs || sandbox?.dev_log || sandbox?.install_log || "No sandbox logs recorded yet."}</pre>
    </div>
    </motion.div>
  </motion.section></>;
}
