"use client";

import { useState } from "react";
import {
  GitCompare,
  NavArrowDown,
  OpenNewWindow,
  ViewColumns3,
} from "iconoir-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { laneLabel, lanePosition } from "@/lib/control/parallel-runs";
import { sessionState } from "@/lib/control/session-presentation";
import type { ControlSessionSummary } from "@/lib/control/session-types";
import {
  MENU_CLASS,
  SEPARATOR_CLASS,
  TopBarMenuItem as Item,
} from "../control-top-bar-menu";
import { CompareView } from "./compare-view";
import { laneRevision, useParallelGroup } from "./use-parallel-group";

/**
 * "Lane k of N" for a session started as one of several parallel lanes, with
 * a menu to jump between lanes and open the compare view. Renders nothing for
 * ordinary sessions.
 */
export function LaneChip({
  session,
  sessions,
  onOpenLane,
  onArchive,
}: {
  session: ControlSessionSummary | null;
  /** Loaded sidebar sessions; archive acts on these records. */
  sessions: ControlSessionSummary[];
  onOpenLane: (sessionId: string) => void;
  onArchive: (targets: ControlSessionSummary[]) => Promise<unknown>;
}) {
  const groupId = session?.parallel_group_id ?? null;
  const [comparing, setComparing] = useState(false);
  // Siblings arrive after lane 1 opens and lanes change state while they
  // run; the summary refetches only when this group's listed lanes change.
  const group = useParallelGroup(groupId, laneRevision(sessions, groupId));
  const refresh = () => void group.mutate();

  if (!session || !groupId) return null;
  const lanes = group.data?.lanes ?? [];
  const position = lanePosition(
    lanes.map((lane) => lane.sessionId),
    session.id
  );
  const label = position ? laneLabel(position) : "Parallel session";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-testid="parallel-lane-chip"
            className="control-chip control-chip--quiet control-chip--on h-6 px-2 text-xs"
          >
            <ViewColumns3 strokeWidth={1.8} aria-hidden="true" />
            {label}
            <NavArrowDown strokeWidth={2} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className={MENU_CLASS}>
          <Item
            icon={GitCompare}
            onSelect={() => {
              setComparing(true);
              refresh();
            }}
          >
            Compare lanes
          </Item>
          {lanes.length > 0 ? (
            <DropdownMenuSeparator className={SEPARATOR_CLASS} />
          ) : null}
          {lanes.map((lane) => (
            <Item
              key={lane.sessionId}
              icon={OpenNewWindow}
              disabled={lane.sessionId === session.id || lane.archived}
              title={
                lane.sessionId === session.id
                  ? "You are viewing this lane"
                  : lane.archived
                    ? "This lane is archived"
                    : undefined
              }
              onSelect={() => onOpenLane(lane.sessionId)}
            >
              <span className="flex-1">Lane {lane.lane}</span>
              <span className="app-meta">
                {lane.archived
                  ? "Archived"
                  : (sessionState(lane)?.label ?? "")}
              </span>
            </Item>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <CompareView
        open={comparing}
        onOpenChange={setComparing}
        group={group.data}
        loading={group.isLoading}
        error={group.error ? "Could not load these sessions. Try again." : null}
        currentSessionId={session.id}
        onOpenLane={(id) => {
          setComparing(false);
          onOpenLane(id);
        }}
        onKeepLane={(kept, others) => {
          setComparing(false);
          if (kept.sessionId !== session.id) onOpenLane(kept.sessionId);
          const ids = new Set(others.map((lane) => lane.sessionId));
          const targets = sessions.filter((entry) => ids.has(entry.id));
          if (targets.length === 0) return;
          void onArchive(targets).finally(refresh);
        }}
      />
    </>
  );
}
