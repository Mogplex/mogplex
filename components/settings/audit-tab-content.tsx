"use client";

import { useRef, useState } from "react";
import { Chip } from "@/components/kit/controls";
import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table";
import { EmptyState } from "@/components/kit/empty-state";
import {
  SettingsAvatar,
  SettingsCard,
  SettingsNote,
  SettingsSection,
} from "@/components/kit/settings";
import { StatusDot } from "@/components/kit/status-dot";
import { Button } from "@/components/ui/button";
import type {
  TeamAuditEvent,
  TeamAuditEventsResponse,
  TeamMembersResponse,
} from "@/lib/team-api-types";
import { formatTeamAuditPayload } from "@/lib/team-audit-presentation";
import { fetchTeamSettingsJson, formatAuditAction, formatDateTime } from "./team-settings-helpers";

type AuditTabContentProps = {
  teamId: string;
  auditData: TeamAuditEventsResponse | undefined;
  auditError: Error | undefined;
  members: TeamMembersResponse["members"];
};

type OlderPages = {
  /** The first page as it was when paging started; the live one keeps revalidating. */
  firstPage: TeamAuditEvent[];
  events: TeamAuditEvent[];
  nextCursor: string | null;
};

const COLUMNS = "28px minmax(0,1.3fr) 120px minmax(0,1fr) 128px auto";

/**
 * The first page comes with the team settings; older pages load on request
 * through the route's keyset cursor. While paging, the list renders the first
 * page as it was when paging started, so a revalidation cannot open a gap or
 * duplicate a row above the older pages; a note offers the newest events.
 */
export function AuditTabContent({
  teamId,
  auditData,
  auditError,
  members,
}: AuditTabContentProps) {
  const [older, setOlder] = useState<OlderPages | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  // Bumped by Show newest so a page that lands afterwards is ignored.
  const pagingRunRef = useRef(0);

  const liveFirstPage = auditData?.events ?? [];
  const firstPage = older ? older.firstPage : liveFirstPage;
  const events = [...firstPage, ...(older?.events ?? [])];
  const nextCursor = older ? older.nextCursor : auditData?.nextCursor ?? null;
  const newerEventsArrived =
    older !== null && liveFirstPage[0]?.id !== older.firstPage[0]?.id;
  const actorsById = new Map(members.map((member) => [member.userId, member]));

  async function loadOlder() {
    if (!nextCursor) return;
    const run = pagingRunRef.current;
    setLoadingOlder(true);
    setOlderError(null);
    try {
      const page = await fetchTeamSettingsJson<TeamAuditEventsResponse>(
        teamId,
        `/api/teams/${teamId}/audit-events?cursor=${encodeURIComponent(nextCursor)}`
      );
      if (run !== pagingRunRef.current) return;
      setOlder((current) => ({
        firstPage: current?.firstPage ?? liveFirstPage,
        events: [...(current?.events ?? []), ...page.events],
        nextCursor: page.nextCursor,
      }));
    } catch (cause) {
      if (run !== pagingRunRef.current) return;
      setOlderError(cause instanceof Error ? cause.message : "Unable to load older events");
    } finally {
      if (run === pagingRunRef.current) setLoadingOlder(false);
    }
  }

  function showNewest() {
    pagingRunRef.current += 1;
    setOlder(null);
    setOlderError(null);
    setLoadingOlder(false);
  }

  return (
    <SettingsSection
      title="Audit log"
      count={events.length > 0 ? events.length : undefined}
      description="Newest first. A denied action carries the rule that stopped it."
    >
      {auditError && (
        <SettingsNote tone="bad" lead={<StatusDot tone="bad" />}>
          Unable to load audit events.
        </SettingsNote>
      )}
      {newerEventsArrived ? (
        <SettingsNote
          role="status"
          lead={<StatusDot tone="info" />}
          actions={
            <Button type="button" variant="secondary" size="sm" onClick={showNewest}>
              Show newest
            </Button>
          }
        >
          New events have arrived since you started paging.
        </SettingsNote>
      ) : null}
      <SettingsCard>
        {events.length === 0 && !auditError ? (
          <EmptyState title="No audit events yet." text="Member, key, model and denied-action changes appear here." />
        ) : events.length > 0 ? (
          <DataTable columns={COLUMNS} aria-label="Audit events">
            <DataTableHead>
              <DataTableHeadCell>
                <span className="sr-only">Actor</span>
              </DataTableHeadCell>
              <DataTableHeadCell>Action</DataTableHeadCell>
              <DataTableHeadCell>By</DataTableHeadCell>
              <DataTableHeadCell>Target</DataTableHeadCell>
              <DataTableHeadCell>When</DataTableHeadCell>
              <DataTableHeadCell align="end">Result</DataTableHeadCell>
            </DataTableHead>
            {events.map((event) => {
              const actor = event.actorUserId ? actorsById.get(event.actorUserId) : undefined;
              const actorLabel = actor
                ? actor.name || actor.username || actor.email || actor.userId
                : event.authSource
                  ? event.authSource.replaceAll("_", " ")
                  : "System";
              const payloadSummary = formatTeamAuditPayload(event.payload);
              return (
                <DataTableRow key={event.id}>
                  <DataCell variant="lead">
                    <SettingsAvatar name={actorLabel} src={actor?.avatarUrl} round size="sm" />
                  </DataCell>
                  <DataCell variant="main">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-mono text-xs">
                        {formatAuditAction(event.action)}
                      </span>
                      {payloadSummary ? (
                        <span className="app-meta truncate">{payloadSummary}</span>
                      ) : null}
                    </span>
                  </DataCell>
                  <DataCell>{actorLabel}</DataCell>
                  <DataCell>
                    {event.targetType}
                    {event.targetId ? ` · ${event.targetId}` : ""}
                  </DataCell>
                  <DataCell variant="num">{formatDateTime(event.createdAt)}</DataCell>
                  <DataCell variant="end">
                    <Chip>
                      <StatusDot tone={event.decisionCode ? "warn" : "neutral"} />
                      {event.decisionCode ? event.decisionCode.replace(/_/g, " ") : "recorded"}
                    </Chip>
                  </DataCell>
                </DataTableRow>
              );
            })}
          </DataTable>
        ) : null}
      </SettingsCard>
      {olderError ? (
        <SettingsNote tone="bad" role="alert" lead={<StatusDot tone="bad" />} className="mt-2">
          {olderError}
        </SettingsNote>
      ) : null}
      {nextCursor ? (
        <div className="mt-3 flex justify-center">
          <Button type="button" variant="ghost" size="sm" disabled={loadingOlder} onClick={() => void loadOlder()}>
            {loadingOlder ? "Loading…" : "Load older events"}
          </Button>
        </div>
      ) : null}
    </SettingsSection>
  );
}
