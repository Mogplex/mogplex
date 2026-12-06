"use client";

import { useState, type ReactNode } from "react";
import { Book, GitBranch, MoreHoriz, NavArrowDown } from "iconoir-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ConfirmCommandDialog,
  DiscardChangesDialog,
  TopBarPromptDialog,
  type TopBarPromptKind,
} from "./control-top-bar-dialogs";
import { ControlTopBarActionsMenu } from "./control-top-bar-actions-menu";
import { ControlTopBarGitMenu } from "./control-top-bar-git-menu";
import { MENU_CLASS, TRIGGER_CLASS } from "./control-top-bar-menu";
import { OpenMenuItems, SessionMenuItems } from "./control-top-bar-items";
import { ControlPhoneMenu } from "./control-phone-menu";
import {
  useDirectCommands,
  type DirectCommandsTarget,
} from "./use-direct-commands";
import { RepoProjectMark } from "@/components/project-mark";
import { projectColorClass } from "@/lib/control/session-groups";
import type { Repo } from "@/lib/types";

export type ControlTopBarProps = {
  sessionNavigation?: ReactNode;
  /** Reopens the closed task tools panel (desktop). */
  toolsToggle?: ReactNode;
  /** The phone view strip's menu slot; the head's menus fold into it below 1024. */
  phoneMenuTarget?: HTMLElement | null;
  /** Task tool rows that lead the phone menu. */
  phoneToolItems?: ReactNode;
  /** Lane chip for a session started as one of several parallel lanes. */
  laneChip?: ReactNode;
  /** Project/repo label for the breadcrumb; null when nothing is selected. */
  projectName: string | null;
  /** The session's repo, for its colour and icon mark; null shows a book. */
  projectRepo?: Repo | null;
  /** Selected session title; null when nothing is selected. */
  sessionTitle: string | null;
  /** Working branch reported by the active sandbox; null when unknown. */
  branch: string | null;
  /** Model the session's turns run on; null until one is chosen. */
  modelId?: string | null;
  /** A session is active, so agent instructions can be sent. */
  hasSession: boolean;
  /** A run is streaming; agent instructions are blocked until it ends. */
  chatPending: boolean;
  /** Preview URL of the selected running sandbox, if any. */
  previewUrl: string | null;
  /** full_name of the repo behind the active sandbox, if known. */
  repoFullName: string | null;
  /** Where header checks and custom commands run directly. */
  directCommands: DirectCommandsTarget;
  /** Streams an instruction to the agent (same path as the composer). */
  onSendInstruction: (text: string) => void;
  onOpenTerminal: () => void;
  onOpenPreview: () => void;
  onStartSandbox: () => void;
  onScheduleAutomation: () => void;
  onRename: (title: string) => void;
  onArchive: () => void;
  onExportTranscript: () => void;
  onCopyLink: () => void;
};

function shortModelName(modelId: string) {
  return modelId.split("/").pop() ?? modelId;
}

export function ControlTopBar({
  sessionNavigation,
  toolsToggle,
  phoneMenuTarget = null,
  phoneToolItems = null,
  laneChip,
  projectName,
  projectRepo,
  sessionTitle,
  branch,
  modelId = null,
  hasSession,
  chatPending,
  previewUrl,
  repoFullName,
  directCommands,
  onSendInstruction,
  onOpenTerminal,
  onOpenPreview,
  onStartSandbox,
  onScheduleAutomation,
  onRename,
  onArchive,
  onExportTranscript,
  onCopyLink,
}: ControlTopBarProps) {
  const [prompt, setPrompt] = useState<TopBarPromptKind | null>(null);
  const [promptValue, setPromptValue] = useState("");
  const [discardOpen, setDiscardOpen] = useState(false);
  const commands = useDirectCommands(directCommands);

  const agentReady = hasSession && !chatPending;
  const agentBlockReason = !hasSession
    ? "Select a session first"
    : chatPending
      ? "Wait for the current run to finish"
      : undefined;

  const openPrompt = (kind: TopBarPromptKind, initial = "") => {
    setPromptValue(initial);
    setPrompt(kind);
  };

  const submitPrompt = () => {
    const value = promptValue.trim();
    if (!value) return;
    if (prompt === "command") {
      commands.runCustom(value);
    } else if (prompt === "branch") {
      onSendInstruction(
        `Create a new branch named \`${value}\` from the current state, commit the current changes with a conventional commit message, and push the new branch.`
      );
    } else if (prompt === "rename") {
      onRename(value);
    }
    setPrompt(null);
    setPromptValue("");
  };

  const title = sessionTitle ?? "No session selected";
  const actionItems = {
    commands, agentReady, agentBlockReason, previewUrl, onSendInstruction, onOpenPreview,
    onRunCustom: () => openPrompt("command"), onStartSandbox, onScheduleAutomation,
  };
  const openItems = { previewUrl, repoFullName, onOpenPreview, onOpenTerminal };
  const gitItems = {
    branch, agentReady, agentBlockReason, onSendInstruction,
    onCommitToNewBranch: () => openPrompt("branch"), onDiscard: () => setDiscardOpen(true),
  };
  const sessionItems = {
    hasSession, onCopyLink, onExportTranscript, onArchive,
    onRename: () => openPrompt("rename", sessionTitle ?? ""),
  };
  const actions = (
    <div className="task-header-actions control-head-actions">
      <ControlTopBarActionsMenu {...actionItems} />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" data-action-trigger aria-label="Open" className={TRIGGER_CLASS}>
            <span data-task-header-label>Open</span>
            <NavArrowDown data-task-header-label className="size-3 text-[var(--text-4)]" strokeWidth={2} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={MENU_CLASS}>
          <OpenMenuItems {...openItems} />
        </DropdownMenuContent>
      </DropdownMenu>

      <ControlTopBarGitMenu hasSession={hasSession} {...gitItems} />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="More options"
            className="control-icon-btn"
          >
            <MoreHoriz className="size-4" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={`${MENU_CLASS} w-56`}>
          <SessionMenuItems {...sessionItems} />
        </DropdownMenuContent>
      </DropdownMenu>
      {toolsToggle}
    </div>
  );

  return (
    <header className="control-task-header control-task-head">
      {/* One row at every width: the sessions sheet trigger (phone only), the
          title with its repo, branch and model line, and the action menus,
          which drop their labels below 1024. */}
      {sessionNavigation}
      <div className="control-head-text">
        <h1 className="app-page-title">
          {title}
          {laneChip ? <span className="ml-2 inline-flex align-middle">{laneChip}</span> : null}
        </h1>
        <p className="control-head-sub">
          {projectRepo ? (
            <span data-task-header-context className="contents">
              <RepoProjectMark repo={projectRepo} fallbackClass={projectColorClass(projectRepo.full_name)} />
            </span>
          ) : (
            <Book data-task-header-context strokeWidth={1.8} aria-hidden="true" />
          )}
          <span data-task-header-context className="control-head-crumb">{projectName ?? "Control"}</span>
          {branch ? (
            <>
              <span className="control-dot" aria-hidden="true">·</span>
              <GitBranch strokeWidth={1.8} aria-hidden="true" />
              <span className="control-mono control-head-crumb">{branch}</span>
            </>
          ) : null}
          {modelId ? (
            <>
              <span className="control-dot" aria-hidden="true">·</span>
              <span className="control-head-crumb">{shortModelName(modelId)}</span>
            </>
          ) : null}
        </p>
      </div>
      {actions}
      {phoneMenuTarget ? <ControlPhoneMenu target={phoneMenuTarget} toolItems={phoneToolItems} actions={actionItems} open={openItems} git={gitItems} hasSession={hasSession} session={sessionItems} /> : null}

      <TopBarPromptDialog
        kind={prompt}
        value={promptValue}
        onChange={setPromptValue}
        onSubmit={submitPrompt}
        onClose={() => setPrompt(null)}
      />
      <DiscardChangesDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        onConfirm={() =>
          onSendInstruction(
            "Discard ALL uncommitted changes in the working tree (staged and unstaged) and remove untracked files. This is destructive; do exactly this and nothing more."
          )
        }
      />
      <ConfirmCommandDialog
        pending={commands.confirmation}
        onCancel={commands.cancelConfirmation}
        onConfirm={commands.confirm}
      />
    </header>
  );
}
