"use client";

import { Chip } from "@/components/kit/controls";
import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table";
import { SettingsAvatar } from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import type { TeamAuditEvent, TeamMembersResponse } from "@/lib/team-api-types";
import { formatTeamAuditPayload } from "@/lib/team-audit-presentation";
import { formatDateTime } from "./team-settings-helpers";

type Member = TeamMembersResponse["members"][number];

/** Fixed tracks so every row lines up under the head: avatar, action, actor, target, result, time. */
const COLUMNS = "24px minmax(0,1fr) 112px minmax(0,1fr) 168px 104px";

const memberName = (member: Member) =>
  member.name || member.username || member.email || member.userId;

/**
 * Audit events as the kit table: action in dot notation, actor, target
 * (a member target shows the person's name), result chip and time. Below
 * 1024 each event is a card: action and time, "actor · target", result.
 */
export function AuditTable({
  events,
  members,
}: {
  events: TeamAuditEvent[];
  members: Member[];
}) {
  const byId = new Map(members.map((member) => [member.userId, member]));
  return (
    <DataTable columns={COLUMNS} aria-label="Audit events" className="set-audit-table">
      <DataTableHead>
        <DataTableHeadCell>
          <span className="sr-only">Actor avatar</span>
        </DataTableHeadCell>
        <DataTableHeadCell>Action</DataTableHeadCell>
        <DataTableHeadCell>Actor</DataTableHeadCell>
        <DataTableHeadCell>Target</DataTableHeadCell>
        <DataTableHeadCell>Result</DataTableHeadCell>
        <DataTableHeadCell align="end">Time</DataTableHeadCell>
      </DataTableHead>
      {events.map((event) => {
        const actor = event.actorUserId ? byId.get(event.actorUserId) : undefined;
        const actorLabel = actor
          ? memberName(actor)
          : event.authSource
            ? event.authSource.replaceAll("_", " ")
            : "System";
        const targetMember =
          event.targetType === "member" && event.targetId
            ? byId.get(event.targetId)
            : undefined;
        const targetName = targetMember ? memberName(targetMember) : event.targetId;
        const target = targetName
          ? `${event.targetType} · ${targetName}`
          : event.targetType;
        const result = (
          <Chip>
            {event.decisionCode ? <SettingsStatus tone="bad" label="Denied" /> : null}
            {event.decisionCode ? event.decisionCode.replace(/_/g, " ") : "recorded"}
          </Chip>
        );
        return (
          <DataTableRow key={event.id}>
            <DataCell variant="lead">
              <SettingsAvatar name={actorLabel} src={actor?.avatarUrl} round size="sm" />
            </DataCell>
            <DataCell variant="main">
              <span
                className="set-audit-action"
                title={formatTeamAuditPayload(event.payload) ?? undefined}
              >
                {event.action}
              </span>
            </DataCell>
            <DataCell deskOnly className="set-audit-actor">
              {actorLabel}
            </DataCell>
            <DataCell deskOnly>{target}</DataCell>
            <DataCell deskOnly>{result}</DataCell>
            <DataCell variant="end">{formatDateTime(event.createdAt)}</DataCell>
            <DataCell cardOnly>{`${actorLabel} · ${target}`}</DataCell>
            <DataCell cardOnly className="set-audit-card-result">
              {result}
            </DataCell>
          </DataTableRow>
        );
      })}
    </DataTable>
  );
}
