"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { EmptyState } from "@/components/kit/empty-state";
import { SettingsCard, SettingsNote } from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import { Button } from "@/components/ui/button";
import type {
  TeamAuditEvent,
  TeamAuditEventsResponse,
  TeamMembersResponse,
} from "@/lib/team-api-types";
import {
  NO_TEAM_AUDIT_FILTERS,
  teamAuditFilterParams,
  type TeamAuditFilters,
} from "@/lib/team-audit-filters";
import { AuditFilters } from "./audit-filters";
import { AuditTable } from "./audit-table";
import { fetchTeamSettingsJson } from "./team-settings-helpers";
import "./audit.css";

type AuditTabContentProps = {
  teamId: string;
  members: TeamMembersResponse["members"];
};

type OlderPages = {
  /** The filter set the pages belong to; a filter change drops them. */
  filterKey: string;
  /** The first page as it was when paging started; the live one keeps revalidating. */
  firstPage: TeamAuditEvent[];
  events: TeamAuditEvent[];
  nextCursor: string | null;
};

/** The first page, tagged with the request it answers. */
type AuditFirstPage = TeamAuditEventsResponse & { requestKey: string };

/** The board opens on the last seven days. */
const INITIAL_FILTERS: TeamAuditFilters = { ...NO_TEAM_AUDIT_FILTERS, sinceDays: 7 };

/**
 * Team audit log: filters and category chips over the first page, which the
 * route returns with per-category counts; older pages load on request
 * through the keyset cursor under the same filters. While paging, the list
 * renders the first page as it was when paging started, so a revalidation
 * cannot open a gap or duplicate a row above the older pages; a note offers
 * the newest events.
 */
export function AuditTabContent({ teamId, members }: AuditTabContentProps) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const filterKey = teamAuditFilterParams(filters).toString();
  const endpoint = `/api/teams/${teamId}/audit-events`;
  const requestKey = `${endpoint}?${filterKey}`;
  const { data, error } = useSWR<AuditFirstPage>(
    requestKey,
    async (url: string) => ({
      ...(await fetchTeamSettingsJson<TeamAuditEventsResponse>(teamId, url)),
      requestKey: url,
    }),
    { keepPreviousData: true }
  );
  // keepPreviousData shows the last filter set's page while the new one
  // loads; its cursor belongs to that result set, so paging waits.
  const dataIsCurrent = data?.requestKey === requestKey;
  const [olderState, setOlder] = useState<OlderPages | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  // Bumped by Show newest and by a filter change so a late page is ignored.
  const pagingRunRef = useRef(0);

  const older = olderState?.filterKey === filterKey ? olderState : null;
  const liveFirstPage = data?.events ?? [];
  const firstPage = older ? older.firstPage : liveFirstPage;
  const events = [...firstPage, ...(older?.events ?? [])];
  const nextCursor = older
    ? older.nextCursor
    : dataIsCurrent
      ? data.nextCursor ?? null
      : null;
  const newerEventsArrived =
    older !== null && liveFirstPage[0]?.id !== older.firstPage[0]?.id;
  const memberOptions = useMemo(
    () =>
      members.map((member) => ({
        userId: member.userId,
        label: member.name || member.username || member.email || member.userId,
      })),
    [members]
  );

  const changeFilters = useCallback((next: TeamAuditFilters) => {
    pagingRunRef.current += 1;
    setLoadingOlder(false);
    setOlderError(null);
    setFilters(next);
  }, []);

  async function loadOlder() {
    if (!nextCursor) return;
    const run = pagingRunRef.current;
    setLoadingOlder(true);
    setOlderError(null);
    const params = teamAuditFilterParams(filters);
    params.set("cursor", nextCursor);
    try {
      const page = await fetchTeamSettingsJson<TeamAuditEventsResponse>(
        teamId,
        `${endpoint}?${params.toString()}`
      );
      if (run !== pagingRunRef.current) return;
      setOlder((current) => ({
        filterKey,
        firstPage: current?.filterKey === filterKey ? current.firstPage : liveFirstPage,
        events: [...(current?.filterKey === filterKey ? current.events : []), ...page.events],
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

  const filtered =
    filters.query !== null ||
    filters.actorUserId !== null ||
    filters.category !== null;

  return (
    <section aria-label="Audit log" className="set-audit">
      <AuditFilters
        filters={filters}
        counts={data?.counts}
        members={memberOptions}
        onChange={changeFilters}
      />
      {error ? (
        <SettingsNote tone="bad" lead={<SettingsStatus tone="bad" />}>
          Unable to load audit events.
        </SettingsNote>
      ) : null}
      {newerEventsArrived ? (
        <SettingsNote
          role="status"
          lead={<SettingsStatus tone="info" />}
          actions={
            <Button type="button" variant="secondary" size="sm" onClick={showNewest}>
              Show newest
            </Button>
          }
        >
          New events have arrived since you started paging.
        </SettingsNote>
      ) : null}
      {events.length > 0 ? (
        <AuditTable events={events} members={members} />
      ) : !error && data ? (
        <SettingsCard>
          <EmptyState
            title={filtered || filters.sinceDays ? "No events match." : "No audit events yet."}
            text={
              filtered || filters.sinceDays
                ? "Widen the time range or clear the search and filters."
                : "Member, key, model and denied-action changes appear here."
            }
          />
        </SettingsCard>
      ) : null}
      {olderError ? (
        <SettingsNote tone="bad" role="alert" lead={<SettingsStatus tone="bad" />} className="mt-2">
          {olderError}
        </SettingsNote>
      ) : null}
      {nextCursor ? (
        <div className="set-audit-more">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={loadingOlder}
            onClick={() => void loadOlder()}
          >
            {loadingOlder ? "Loading…" : "Load older events"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
