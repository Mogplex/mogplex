import { NextResponse } from "next/server";
import { requireProfileId } from "@/lib/auth";
import { loadTeamMembershipAuth } from "@/lib/team-management";
import {
  parseTeamAuditFilters,
  type TeamAuditCounts,
  type TeamAuditFilters,
} from "@/lib/team-audit-filters";
import {
  countTeamAuditEvents,
  listTeamAuditEvents,
  type TeamAuditRow,
} from "@/lib/team-audit-store";
import type {
  TeamAuditEvent,
  TeamAuditEventsResponse,
} from "@/lib/team-api-types";

const PAGE_SIZE = 25;

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
const MAX_UUID_CURSOR = "ffffffff-ffff-ffff-ffff-ffffffffffff";
const ISO_CURSOR_DATE_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u;

type AuditRow = TeamAuditRow;

export type AuditCursor = {
  createdAt: string;
  id: string;
};

type AuditEventsRouteDeps = {
  requireProfileId: typeof requireProfileId;
  loadTeamMembershipAuth: typeof loadTeamMembershipAuth;
  listAuditEvents: (
    teamId: string,
    cursor: AuditCursor | null,
    filters: TeamAuditFilters
  ) => Promise<{ data: AuditRow[] | null; error: { message: string } | null }>;
  countAuditEvents: (
    teamId: string,
    filters: TeamAuditFilters
  ) => Promise<{
    data: TeamAuditCounts | null;
    error: { message: string } | null;
  }>;
  logError: (message: string, error: { message: string }) => void;
};

const defaultAuditEventsRouteDeps: AuditEventsRouteDeps = {
  requireProfileId,
  loadTeamMembershipAuth,
  async listAuditEvents(teamId, cursor, filters) {
    try {
      const data = await listTeamAuditEvents(
        teamId,
        filters,
        cursor,
        PAGE_SIZE + 1
      );
      return { data, error: null };
    } catch (error) {
      return { data: null, error: { message: errorMessage(error) } };
    }
  },
  async countAuditEvents(teamId, filters) {
    try {
      return { data: await countTeamAuditEvents(teamId, filters), error: null };
    } catch (error) {
      return { data: null, error: { message: errorMessage(error) } };
    }
  },
  logError(message, error) {
    console.error(message, error);
  },
};

function isValidCursorId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(
      value
    )
  );
}

function isValidCursorDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ISO_CURSOR_DATE_PATTERN.test(value) &&
    !Number.isNaN(new Date(value).getTime())
  );
}

export function encodeAuditCursor(row: Pick<AuditRow, "created_at" | "id">) {
  return Buffer.from(
    JSON.stringify({ createdAt: row.created_at, id: row.id }),
    "utf8"
  ).toString("base64url");
}

function readCursor(request: Request) {
  const raw = new URL(request.url).searchParams.get("cursor");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8")
    ) as {
      createdAt?: unknown;
      id?: unknown;
    };
    if (isValidCursorDate(parsed.createdAt) && isValidCursorId(parsed.id)) {
      return { createdAt: parsed.createdAt, id: parsed.id };
    }
    // Parsed composite cursors must match the current strict shape. The
    // fallback below is only for pre-opaque raw timestamp cursors.
    return undefined;
  } catch {
    // Older callers may still send the pre-opaque timestamp cursor. Accept it
    // as a best-effort fallback while new responses use the stable composite
    // cursor shape.
    return isValidCursorDate(raw)
      ? { createdAt: raw, id: MAX_UUID_CURSOR }
      : undefined;
  }
}

function toAuditEvent(row: AuditRow): TeamAuditEvent {
  return {
    id: row.id,
    action: row.action,
    decisionCode: row.decision_code,
    targetType: row.target_type,
    targetId: row.target_id,
    actorUserId: row.actor_user_id,
    repoId: row.repo_id,
    sandboxRecordId: row.sandbox_record_id,
    aiCallId: row.ai_call_id,
    jobRunId: row.job_run_id,
    requestId: row.request_id,
    authSource: row.auth_source,
    payload: row.payload ?? {},
    createdAt: row.created_at,
  };
}

export function createTeamAuditEventsGetHandler(
  overrides: Partial<AuditEventsRouteDeps> = {}
) {
  const deps: AuditEventsRouteDeps = {
    ...defaultAuditEventsRouteDeps,
    ...overrides,
  };

  return async function GET(
    request: Request,
    context: { params: Promise<{ teamId: string }> }
  ) {
    const profileId = await deps.requireProfileId();
    if (profileId instanceof Response) return profileId;

    const cursor = readCursor(request);
    if (cursor === undefined) {
      return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
    }
    const filters = parseTeamAuditFilters(new URL(request.url).searchParams);
    if (!filters) {
      return NextResponse.json({ error: "Invalid filter" }, { status: 400 });
    }

    const { teamId } = await context.params;
    const auth = await deps.loadTeamMembershipAuth(teamId, profileId);
    if (!auth.ok) {
      if (auth.status === 500) {
        return NextResponse.json(
          { error: "Internal server error" },
          { status: 500 }
        );
      }
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!auth.canManage) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Counts only ride on the first page; older pages reuse the chips.
    const [list, counts] = await Promise.all([
      deps.listAuditEvents(teamId, cursor, filters),
      cursor ? null : deps.countAuditEvents(teamId, filters),
    ]);
    const failure = list.error ?? counts?.error;
    if (failure) {
      deps.logError("Audit events query failed", failure);
      return NextResponse.json(
        { error: "Internal server error" },
        { status: 500 }
      );
    }
    const { data } = list;

    const rows = data ?? [];
    const pageRows = rows.slice(0, PAGE_SIZE);
    const nextCursor =
      rows.length > PAGE_SIZE && pageRows.at(-1)
        ? encodeAuditCursor(pageRows.at(-1)!)
        : null;

    return NextResponse.json<TeamAuditEventsResponse>({
      events: pageRows.map(toAuditEvent),
      nextCursor,
      viewer: { canManage: true },
      ...(counts?.data ? { counts: counts.data } : {}),
    });
  };
}

export const GET = createTeamAuditEventsGetHandler();
