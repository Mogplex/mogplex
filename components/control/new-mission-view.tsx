"use client";

import { Network } from "iconoir-react";
import type { Repo } from "@/lib/types";
import type { NewSessionSendOptions } from "./parallel/use-parallel-launch";
import { NewMissionComposer } from "./new-mission-composer";
import { SessionList } from "./session-list";
import { MobileSessionList } from "./mobile-session-list";
import type { ControlSessionSummary } from "@/lib/control/session-types";
import type { NewSessionTarget } from "./session-list-actions";
import type { SessionArchiveControls } from "./use-session-archive";
import type { SessionLoadState } from "./session-list";
import { ControlConversationLoading, ControlErrorBanner } from "./control-load-state";

/**
 * Standalone view shown when there is no mission selected (fresh load or the
 * user asked for a new session): session rail and centered composer.
 */
export function NewMissionView({
  repos,
  sessions,
  sessionId,
  workingIds,
  canCancel,
  onCancel,
  onCreate,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  preferredRepoId,
  composerKey,
  archive,
  reposLoading,
  loadState,
  loading = false,
  selectionError,
  retrySelection,
}: {
  repos: Repo[];
  sessions: ControlSessionSummary[];
  sessionId: string | null;
  workingIds: ReadonlySet<string>;
  canCancel: boolean;
  onCancel: () => void;
  onCreate: (
    text: string,
    project: string,
    repoId: string | null,
    options: NewSessionSendOptions,
    createdRepo?: Repo
  ) => Promise<boolean>;
  onSelectSession: (id: string) => void;
  onNewSession: (target?: NewSessionTarget) => void;
  onDeleteSession: (id: string) => Promise<boolean>;
  /** Repo the picker opens on until the user changes it; null = default. */
  preferredRepoId: string | null;
  /** Changes whenever a new session is requested, resetting the composer. */
  composerKey: number;
  archive: SessionArchiveControls;
  reposLoading: boolean;
  loadState: SessionLoadState;
  loading?: boolean;
  selectionError: string | null;
  retrySelection: () => void;
}) {
  const sessionListProps = {
    loadState, sessions, selectedId: sessionId, workingIds,
    onSelect: onSelectSession, onNew: onNewSession, onDelete: onDeleteSession, archive,
  };
  return (
    <div className="app-control-shell flex h-full overflow-hidden">
      <SessionList {...sessionListProps} />
      <main
        className="app-chat-column flex min-w-0 flex-1 flex-col"
        aria-label="Command Center"
      >
        <div className="border-border flex h-14 shrink-0 items-center gap-2 border-b px-4 sm:gap-3 sm:px-6">
          <MobileSessionList {...sessionListProps} />
          <h1 className="min-w-0 truncate text-lg font-semibold sm:text-xl">Command Center</h1>
          <span className="bg-secondary text-secondary-foreground hidden sm:inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-xs">
            <Network
              className="text-accent-blue size-3.5"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            Orchestrator
          </span>
        </div>
        <ControlErrorBanner message={selectionError} onRetry={retrySelection} />
        {loading ? <ControlConversationLoading /> : <NewMissionComposer
          key={composerKey}
          repos={repos}
          reposLoading={reposLoading}
          preferredRepoId={preferredRepoId}
          onCancel={canCancel ? onCancel : undefined}
          onCreate={onCreate}
        />}
      </main>
    </div>
  );
}
