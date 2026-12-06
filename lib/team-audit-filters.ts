/**
 * Filters for a team's audit log: free text over action and target, one
 * actor, a time window, and a category. Categories group the recorded action
 * names (see the `recordTeamAuditEvent` callers) the way the Audit page's
 * chips do; "denied" is any event that carries the rule that stopped it.
 */
export const TEAM_AUDIT_CATEGORIES = [
  "denied",
  "members",
  "keys",
  "github",
] as const;

export type TeamAuditCategory = (typeof TEAM_AUDIT_CATEGORIES)[number];

export const TEAM_AUDIT_SINCE_DAYS = [1, 7, 30, 90] as const;

export type TeamAuditSinceDays = (typeof TEAM_AUDIT_SINCE_DAYS)[number];

export type TeamAuditFilters = {
  /** Case-insensitive substring of the action, target type or target id. */
  query: string | null;
  actorUserId: string | null;
  sinceDays: TeamAuditSinceDays | null;
  category: TeamAuditCategory | null;
};

export type TeamAuditCounts = Record<"all" | TeamAuditCategory, number>;

export const NO_TEAM_AUDIT_FILTERS: TeamAuditFilters = {
  query: null,
  actorUserId: null,
  sinceDays: null,
  category: null,
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const MAX_QUERY_LENGTH = 200;

const isCategory = (value: string): value is TeamAuditCategory =>
  (TEAM_AUDIT_CATEGORIES as readonly string[]).includes(value);

/**
 * Reads `q`, `actor`, `since` and `category` from a request's search params.
 * Returns `null` when one is present but not a value the page can send, so
 * the route answers 400 instead of silently widening the result.
 */
export function parseTeamAuditFilters(
  params: URLSearchParams
): TeamAuditFilters | null {
  const query = params.get("q")?.trim() || null;
  if (query && query.length > MAX_QUERY_LENGTH) return null;

  const actorUserId = params.get("actor") || null;
  if (actorUserId && !UUID_PATTERN.test(actorUserId)) return null;

  const rawSince = params.get("since");
  let sinceDays: TeamAuditSinceDays | null = null;
  if (rawSince) {
    const days = Number(rawSince);
    const known = TEAM_AUDIT_SINCE_DAYS.find((value) => value === days);
    if (!known) return null;
    sinceDays = known;
  }

  const rawCategory = params.get("category");
  if (rawCategory && !isCategory(rawCategory)) return null;
  const category = rawCategory && isCategory(rawCategory) ? rawCategory : null;

  return { query, actorUserId, sinceDays, category };
}

/** Search params for a filter set, in a stable order; empty filters drop out. */
export function teamAuditFilterParams(filters: TeamAuditFilters) {
  const params = new URLSearchParams();
  if (filters.query) params.set("q", filters.query);
  if (filters.actorUserId) params.set("actor", filters.actorUserId);
  if (filters.sinceDays) params.set("since", String(filters.sinceDays));
  if (filters.category) params.set("category", filters.category);
  return params;
}
