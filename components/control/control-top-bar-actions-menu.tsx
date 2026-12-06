"use client";

import {
  Clock,
  Eye,
  Flask,
  GitPullRequest,
  Hammer,
  Package,
  Plus,
  Sparks,
  Terminal,
  Type,
} from "iconoir-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CheckKind } from "@/lib/agents/orchestrator/checks/plan";
import {
  MENU_CLASS,
  SEPARATOR_CLASS,
  TopBarMenuItem as Item,
  TRIGGER_CLASS,
} from "./control-top-bar-menu";
import type { useDirectCommands } from "./use-direct-commands";

const CHECK_ITEMS: Array<{ kind: CheckKind; label: string; icon: typeof Flask }> = [
  { kind: "test", label: "Run tests", icon: Flask },
  { kind: "typecheck", label: "Typecheck", icon: Type },
  { kind: "lint", label: "Lint", icon: Sparks },
  { kind: "build", label: "Build", icon: Hammer },
];

type ActionsMenuProps = {
  commands: ReturnType<typeof useDirectCommands>;
  agentReady: boolean;
  agentBlockReason?: string;
  previewUrl: string | null;
  onSendInstruction: (text: string) => void;
  onOpenPreview: () => void;
  onRunCustom: () => void;
  onStartSandbox: () => void;
  onScheduleAutomation: () => void;
};

/** The "Add action" rows, shared by the head menu and the phone session menu. */
export function ActionsMenuItems({
  commands,
  agentReady,
  agentBlockReason,
  previewUrl,
  onSendInstruction,
  onOpenPreview,
  onRunCustom,
  onStartSandbox,
  onScheduleAutomation,
}: ActionsMenuProps) {
  return (
    <>
      {CHECK_ITEMS.map(({ kind, label, icon }) => {
        const check = commands.checkFor(kind);
        return (
          <Item
            key={kind}
            icon={icon}
            disabled={!check.command}
            title={check.command ?? check.reason}
            onSelect={() => commands.runCheck(kind)}
          >
            {label}
          </Item>
        );
      })}
      <Item
        icon={Terminal}
        disabled={Boolean(commands.disabledReason)}
        title={commands.disabledReason}
        onSelect={onRunCustom}
      >
        Run custom command…
      </Item>
      <DropdownMenuSeparator className={SEPARATOR_CLASS} />
      <Item
        icon={GitPullRequest}
        disabled={!agentReady}
        title={agentBlockReason}
        onSelect={() =>
          onSendInstruction(
            "Create a pull request for the current work: commit any pending changes with a conventional commit message, push the branch, and open a pull request with a clear title and summary."
          )
        }
      >
        Create pull request
      </Item>
      <Item
        icon={Eye}
        disabled={!previewUrl && !agentReady}
        title={
          previewUrl
            ? previewUrl
            : (agentBlockReason ?? "No sandbox preview available")
        }
        onSelect={() => {
          if (previewUrl) {
            onOpenPreview();
          } else {
            onSendInstruction(
              "Start the project's dev server in the sandbox and share its preview URL."
            );
          }
        }}
      >
        Deploy preview
      </Item>
      <DropdownMenuSeparator className={SEPARATOR_CLASS} />
      <Item icon={Package} onSelect={onStartSandbox}>
        Start sandbox
      </Item>
      <Item icon={Clock} onSelect={onScheduleAutomation}>
        Schedule automation
      </Item>
    </>
  );
}

/** "Add action": checks and commands run in the sandbox now, beside any running turn. */
export function ControlTopBarActionsMenu(props: ActionsMenuProps) {
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) void props.commands.loadChecks();
      }}
    >
      <DropdownMenuTrigger asChild>
        <button type="button" data-action-trigger aria-label="Add action" className={TRIGGER_CLASS}>
          <Plus className="size-3.5" strokeWidth={2} aria-hidden="true" />
          <span data-task-header-label>Add action</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={MENU_CLASS}>
        <ActionsMenuItems {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
