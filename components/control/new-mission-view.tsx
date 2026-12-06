"use client";

import { PageHead } from "@/components/kit/page-head";
import { useMemo } from "react";
import { lastSessionByRepo } from "@/lib/control/project-helper";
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
import "./new-mission.css";

/** The board's agents glyph for the Orchestrator chip. */
function AgentGlyph() {
  return <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="5" width="10" height="8" rx="2" /><path d="M8 2.5V5M6.25 9h.01M9.75 9h.01" />
  </svg>;
}

/**
 * Standalone view shown when there is no mission selected (fresh load or the
 * user asked for a new session): session rail and centered composer.
 */
export function NewMissionView({
  repos,
  sessions,
  sessionId,
  workingIds,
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
  const lastSessionAt = useMemo(() => lastSessionByRepo(sessions), [sessions]);
  const sessionListProps = {
    loadState, sessions, selectedId: sessionId, workingIds,
    onSelect: onSelectSession, onNew: onNewSession, onDelete: onDeleteSession, archive,
  };
  return (
    <div className="control-shell">
      <SessionList {...sessionListProps} />
      <main className="control-main" aria-label="Command Center">
        <div className="control-head">
          <PageHead
            title="New session"
            description="Choose a project and describe the change."
            actions={
              <span className="control-chip control-chip--quiet control-chip--on">
                <AgentGlyph />
                Orchestrator
              </span>
            }
          />
        </div>
        <div className="control-new-sessions">
          <MobileSessionList {...sessionListProps} trigger="summary" />
        </div>
        <ControlErrorBanner message={selectionError} onRetry={retrySelection} />
        {loading ? <ControlConversationLoading /> : <NewMissionComposer
          key={composerKey}
          repos={repos}
          reposLoading={reposLoading}
          preferredRepoId={preferredRepoId}
          lastSessionAt={lastSessionAt}
          onCreate={onCreate}
        />}
      </main>
    </div>
  );
}
