"use client";

import {
  Archive,
  EditPencil,
  GitBranch,
  GitCommit,
  NavArrowDown,
  Refresh,
  Trash,
} from "iconoir-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MENU_CLASS,
  SEPARATOR_CLASS,
  TopBarMenuItem as Item,
  TRIGGER_CLASS,
} from "./control-top-bar-menu";

type GitMenuProps = {
  hasSession: boolean;
  branch: string | null;
  agentReady: boolean;
  agentBlockReason?: string;
  onSendInstruction: (text: string) => void;
  onCommitToNewBranch: () => void;
  onDiscard: () => void;
};

/** The "Commit & push" rows, shared by the head menu and the phone session menu. */
export function GitMenuItems({
  branch,
  agentReady,
  agentBlockReason,
  onSendInstruction,
  onCommitToNewBranch,
  onDiscard,
}: Omit<GitMenuProps, "hasSession">) {
  return (
    <>
      <Item
        icon={GitCommit}
        disabled={!agentReady || !branch}
        title={branch ? agentBlockReason : "Start a sandbox to enable commit and push"}
        onSelect={() => {
          if (!agentReady || !branch) return;
          onSendInstruction(
            `Commit the current changes with a conventional commit message and push the \`${branch}\` branch.`
          );
        }}
      >
        Commit &amp; push{branch && <> to <span className="font-mono text-[12px]">{branch}</span></>}
      </Item>
      <Item
        icon={GitCommit}
        disabled={!agentReady}
        title={agentBlockReason}
        onSelect={() =>
          onSendInstruction(
            "Commit the current changes with a conventional commit message. Do not push."
          )
        }
      >
        Commit only
      </Item>
      <Item
        icon={GitBranch}
        disabled={!agentReady}
        title={agentBlockReason}
        onSelect={onCommitToNewBranch}
      >
        Commit to new branch…
      </Item>
      <DropdownMenuSeparator className={SEPARATOR_CLASS} />
      <Item
        icon={EditPencil}
        disabled={!agentReady}
        title={agentBlockReason}
        onSelect={() =>
          onSendInstruction(
            "Amend the last commit to include the current changes. Do not push."
          )
        }
      >
        Amend last commit
      </Item>
      <Item
        icon={Refresh}
        disabled={!agentReady}
        title={agentBlockReason}
        onSelect={() =>
          onSendInstruction(
            "Pull the latest `main` and rebase the current branch on it, resolving any conflicts."
          )
        }
      >
        Pull &amp; rebase on{" "}
        <span className="font-mono text-[12px]">main</span>
      </Item>
      <DropdownMenuSeparator className={SEPARATOR_CLASS} />
      <Item
        icon={Archive}
        disabled={!agentReady}
        title={agentBlockReason}
        onSelect={() =>
          onSendInstruction(
            "Stash the current uncommitted changes with a descriptive stash message."
          )
        }
      >
        Stash changes
      </Item>
      <Item
        icon={Trash}
        danger
        disabled={!agentReady}
        title={agentBlockReason}
        onSelect={onDiscard}
      >
        Discard all changes…
      </Item>
    </>
  );
}

/** "Commit & push": Git actions the agent carries out in the session. */
export function ControlTopBarGitMenu({ hasSession, ...props }: GitMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={TRIGGER_CLASS}
          data-action-trigger aria-label="Commit & push"
          disabled={!hasSession}
          title={hasSession ? undefined : "Select a session to commit from"}
        >
          <GitCommit className="size-3.5" strokeWidth={1.8} aria-hidden="true" />
          <span data-task-header-label>Commit &amp; push</span>
          <NavArrowDown data-task-header-label className="size-3 text-[var(--text-4)]" strokeWidth={2} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={MENU_CLASS}>
        <GitMenuItems {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
