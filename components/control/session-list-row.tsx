"use client";

import type { ComponentType, SVGProps } from "react";
import {
  ChatBubbleQuestion,
  CheckCircle,
  Clock,
  Eye,
  GitMerge,
  GitPullRequest,
  SystemRestart,
  XmarkCircle,
} from "iconoir-react";
import {
  UNLINKED_GROUP_NAME,
  UNLINKED_SESSION_DESCRIPTION,
} from "@/lib/control/session-groups";
import {
  sessionDisplayTitle,
  sessionMetaParts,
  type SessionStatePresentation,
  type SessionStateTone,
} from "@/lib/control/session-presentation";
import type {
  ControlSessionSummary,
  SessionQueueStatus,
} from "@/lib/control/session-types";
import { SessionRowActions } from "./session-list-actions";

const GLYPHS: Record<
  SessionQueueStatus,
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  queued: Clock,
  running: SystemRestart,
  needs_input: ChatBubbleQuestion,
  ready_for_review: Eye,
  pr_open: GitPullRequest,
  merged: GitMerge,
  failed: XmarkCircle,
  done: CheckCircle,
};

const TONE_CLASS: Record<SessionStateTone, string> = {
  attention: "text-accent-amber",
  active: "text-accent-blue",
  success: "text-accent-green",
  danger: "text-accent-red",
  neutral: "text-ink-400",
};

/** Icon shape and text carry the state; color only reinforces it. */
export function SessionStateGlyph({
  state,
}: {
  state: SessionStatePresentation | null;
}) {
  if (!state) return <span aria-hidden="true" className="size-3.5 shrink-0" />;
  const Glyph = GLYPHS[state.status];
  return (
    <Glyph
      aria-hidden="true"
      data-session-state={state.status}
      className={`mt-0.5 size-3.5 shrink-0 ${TONE_CLASS[state.tone]} ${
        state.status === "running"
          ? "motion-safe:animate-spin motion-safe:[animation-duration:2s]"
          : ""
      }`}
    />
  );
}

export function SessionRow({
  session,
  state,
  selected,
  onSelect,
  onDelete,
  showProject = false,
}: {
  session: ControlSessionSummary;
  state: SessionStatePresentation | null;
  selected: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => Promise<boolean>;
  showProject?: boolean;
}) {
  const displayTitle = sessionDisplayTitle(session);
  const live = state?.status === "running" || state?.status === "queued";
  const parts = sessionMetaParts(session, {
    showRepo: showProject,
    repoFallback: session.repo_id ? session.project : UNLINKED_GROUP_NAME,
    live,
  });
  return (
    <SessionRowActions session={session} onDelete={onDelete}>
      <button
        type="button"
        aria-current={selected ? "true" : undefined}
        data-control-session-id={session.id}
        onClick={() => onSelect(session.id)}
        className={`flex min-w-0 flex-1 items-start gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
          selected
            ? "bg-ink-750 font-medium text-ink-100"
            : "text-ink-400 hover:bg-ink-800"
        }`}
      >
        <SessionStateGlyph state={state} />
        <span className="min-w-0 flex-1">
          <span className="block truncate" title={displayTitle}>
            {displayTitle}
          </span>
          <span
            title={session.repo_id ? undefined : UNLINKED_SESSION_DESCRIPTION}
            className="block truncate text-xs font-normal text-ink-400"
          >
            {state ? (
              <span className={TONE_CLASS[state.tone]}>{state.label}</span>
            ) : null}
            {parts.map((part, index) => (
              <span key={part.key}>
                {state || index > 0 ? (
                  <span aria-hidden="true"> · </span>
                ) : null}
                {part.label ? (
                  <>
                    <span aria-hidden="true">{part.text}</span>
                    <span className="sr-only">{` ${part.label}`}</span>
                  </>
                ) : (
                  <span className={part.key === "time" ? "tabular-nums" : undefined}>
                    {state || index > 0 ? ` ${part.text}` : part.text}
                  </span>
                )}
              </span>
            ))}
          </span>
        </span>
      </button>
    </SessionRowActions>
  );
}
