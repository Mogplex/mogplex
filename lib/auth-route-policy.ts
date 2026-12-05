type RoutePolicyEntry =
  | { path: string; match: "exact" }
  | { path: string; match: "subtree" }
  | { path: string; match: "prefix" };

/**
 * Sentry's `tunnelRoute` in next.config.mjs. withSentryConfig rewrites only
 * `/monitoring?o=<org>&p=<project>` to the ingest host; anything else under
 * this public path would fall through to the /[scope] catch-all with no scope
 * headers and fail the render.
 */
export const SENTRY_TUNNEL_ROUTE = "/monitoring";

const PUBLIC_ROUTE_PATHS: readonly RoutePolicyEntry[] = [
  { path: "/", match: "exact" },
  { path: "/login", match: "subtree" },
  { path: "/signup", match: "subtree" },
  { path: "/forgot-password", match: "subtree" },
  { path: "/reset-password", match: "subtree" },
  { path: "/request-access", match: "subtree" },
  { path: "/api/auth/", match: "prefix" },
  // c15t consent-manager calls are proxied by next.config.mjs to the hosted
  // consent backend. They must stay public so anonymous marketing/login pages
  // receive JSON consent metadata rather than /login HTML.
  { path: "/api/c15t/", match: "prefix" },
  { path: "/auth/callback", match: "subtree" },
  { path: "/auth/error", match: "subtree" },
  { path: "/oauth/consent", match: "subtree" },
  { path: "/api/oauth/decision", match: "exact" },
  // OAuth/OIDC discovery must never depend on a browser session. Keep the
  // whole standards namespace outside the auth redirect path so clients
  // always receive machine-readable metadata rather than /login HTML.
  { path: "/.well-known/", match: "prefix" },
  // The MCP route owns its bearer validation and must be able to return the
  // RFC 9728 WWW-Authenticate challenge before a client has a token.
  { path: "/api/v1/mogplex/mcp", match: "exact" },
  // This endpoint validates a signed, run-scoped research token itself.
  { path: "/api/harness-research/mcp", match: "exact" },
  { path: "/api/internal/exa", match: "exact" },
  { path: "/api/webhooks/", match: "prefix" },
  // Container health probe: reports configuration presence only, no values.
  { path: "/api/health", match: "exact" },
  // Neon-backend object serving (provider icons); mirrors Supabase Storage's
  // public-bucket semantics, so it is public by definition.
  { path: "/storage/v1/object/public/", match: "prefix" },
  { path: "/workflows", match: "subtree" },
  { path: "/how-it-works", match: "subtree" },
  { path: "/faq", match: "subtree" },
  { path: "/pricing", match: "subtree" },
  { path: "/company", match: "subtree" },
  { path: "/privacy", match: "subtree" },
  { path: "/slack/link", match: "exact" },
  { path: "/slack/connections", match: "exact" },
  { path: "/terms", match: "subtree" },
  { path: "/conduct", match: "subtree" },
  { path: "/install.sh", match: "subtree" },
  { path: "/install.ps1", match: "subtree" },
  { path: "/robots.txt", match: "exact" },
  { path: "/sitemap.xml", match: "exact" },
  { path: "/manifest.webmanifest", match: "exact" },
  { path: SENTRY_TUNNEL_ROUTE, match: "subtree" },
  { path: "/llms.txt", match: "exact" },
  { path: "/api/cli/latest", match: "subtree" },
  // Retired PAT-handoff route: now a static "update your CLI" notice for
  // pre-OAuth CLI builds. Requiring auth would bounce those users through
  // /login just to read an upgrade prompt.
  { path: "/cli-auth", match: "subtree" },
  // Invite accept page must work for logged-out recipients so we can show the
  // team name + "Continue with GitHub" CTA before auth. The page server-fetches
  // the invite (no token-derived data on the URL beyond the bearer token), and
  // the POST accept endpoint still requires session auth.
  { path: "/invite/", match: "prefix" },
  // Email unsubscribe links. Recipients may have no account or session, and
  // mail providers send the RFC 8058 one-click POST with no cookies, so a
  // login redirect breaks opt-out entirely. Both routes authorize by the
  // HMAC signature in the link (lib/email/unsubscribe.ts), never a session.
  // Exact matches: siblings such as /api/unsubscribe-all stay protected.
  { path: "/unsubscribe", match: "exact" },
  { path: "/api/unsubscribe", match: "exact" },
] as const;

const UNSCOPED_AUTHED_ROUTE_PATHS: readonly RoutePolicyEntry[] = [
  { path: "/new", match: "subtree" },
  { path: "/invite", match: "subtree" },
  { path: "/checkout", match: "subtree" },
  { path: "/admin/setup", match: "subtree" },
] as const;

const DELEGATED_INTERNAL_API_PATHS: readonly RoutePolicyEntry[] = [
  { path: "/api/sandbox", match: "subtree" },
] as const;

const MACHINE_AUTH_PATHS: readonly RoutePolicyEntry[] = [
  { path: "/api/cron/", match: "prefix" },
  { path: "/api/agent/review", match: "exact" },
  { path: "/api/jobs/process", match: "exact" },
] as const;

const CLI_BEARER_API_PATHS: readonly RoutePolicyEntry[] = [
  { path: "/api/v1/mogplex", match: "subtree" },
  { path: "/api/settings", match: "exact" },
  { path: "/api/models", match: "exact" },
  { path: "/api/mcp-servers", match: "exact" },
  { path: "/api/sandbox", match: "subtree" },
  { path: "/api/cli/inference/chat/completions", match: "exact" },
  { path: "/api/cli/openai/chat/completions", match: "exact" },
] as const;

// Bearer paths that start or drive billable work directly, or change the
// account settings automations run with. A Mogplex API key set to
// Automations only may not use them (the proxy looks up the key's access);
// full-access keys and interactive logins may. `writes` entries stay
// readable with any key.
const FULL_ACCESS_BEARER_API_PATHS: readonly (RoutePolicyEntry & {
  methods: "all" | "writes";
})[] = [
  { path: "/api/sandbox", match: "subtree", methods: "all" },
  {
    path: "/api/cli/inference/chat/completions",
    match: "exact",
    methods: "all",
  },
  { path: "/api/cli/openai/chat/completions", match: "exact", methods: "all" },
  { path: "/api/settings", match: "exact", methods: "writes" },
  { path: "/api/mcp-servers", match: "exact", methods: "writes" },
] as const;

const READ_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

function matchesDeclaredPath(pathname: string, entry: RoutePolicyEntry) {
  switch (entry.match) {
    case "exact":
      return pathname === entry.path;
    case "prefix":
      return pathname.startsWith(entry.path);
    case "subtree":
      // "subtree" preserves the proxy's legacy bare-entry semantics: the
      // declared path itself plus child paths under `path/`, but never sibling
      // prefixes like `/install.shXXX`.
      return pathname === entry.path || pathname.startsWith(`${entry.path}/`);
  }
}

function matchesDeclaredPaths(
  pathname: string,
  entries: readonly RoutePolicyEntry[]
) {
  return entries.some((entry) => matchesDeclaredPath(pathname, entry));
}

// `+`, not `*`: the rewrite's `has` value `\d*` only applies to a non-empty
// query value, so Next never serves `?o=&p=` through the tunnel.
const SENTRY_TUNNEL_ID_RE = /^\d+$/;

/** True for the URL shape the Sentry SDK sends envelopes to: `?o=<org>&p=<project>`. */
export function isSentryTunnelEnvelopeUrl(url: URL): boolean {
  const orgId = url.searchParams.get("o");
  const projectId = url.searchParams.get("p");
  return (
    (url.pathname === SENTRY_TUNNEL_ROUTE ||
      url.pathname === `${SENTRY_TUNNEL_ROUTE}/`) &&
    orgId !== null &&
    projectId !== null &&
    SENTRY_TUNNEL_ID_RE.test(orgId) &&
    SENTRY_TUNNEL_ID_RE.test(projectId)
  );
}

/**
 * True for a request under the tunnel path that no Sentry rewrite will serve.
 * next.config.mjs sets MOGPLEX_SENTRY_TUNNEL_ROUTE only for builds that
 * install the rewrite; without it, everything under the path is stray.
 */
export function isStraySentryTunnelRequest(
  url: URL,
  tunnelInstalled = process.env.MOGPLEX_SENTRY_TUNNEL_ROUTE ===
    SENTRY_TUNNEL_ROUTE
): boolean {
  if (
    !matchesDeclaredPath(url.pathname, {
      path: SENTRY_TUNNEL_ROUTE,
      match: "subtree",
    })
  ) {
    return false;
  }
  return !(tunnelInstalled && isSentryTunnelEnvelopeUrl(url));
}

/**
 * First path segment of every public and unscoped-authed route. Each one must
 * be a reserved slug: the proxy never resolves a scope under these paths, so a
 * workspace claiming one would only ever render without scope headers.
 */
export function unscopedRouteTopLevelSegments(): ReadonlySet<string> {
  return new Set(
    [...PUBLIC_ROUTE_PATHS, ...UNSCOPED_AUTHED_ROUTE_PATHS]
      .map((entry) => entry.path.split("/")[1])
      .filter((segment) => segment !== "")
  );
}

export function isPublicRoutePath(pathname: string) {
  return matchesDeclaredPaths(pathname, PUBLIC_ROUTE_PATHS);
}

export function isUnscopedAuthedRoutePath(pathname: string) {
  return matchesDeclaredPaths(pathname, UNSCOPED_AUTHED_ROUTE_PATHS);
}

export function allowsDelegatedInternalApiPath(pathname: string) {
  return matchesDeclaredPaths(pathname, DELEGATED_INTERNAL_API_PATHS);
}

export function allowsMachineApiPath(pathname: string) {
  return matchesDeclaredPaths(pathname, MACHINE_AUTH_PATHS);
}

export function allowsCliBearerApiPath(pathname: string) {
  return matchesDeclaredPaths(pathname, CLI_BEARER_API_PATHS);
}

export function allowsCliPatApiPath(pathname: string) {
  return allowsCliBearerApiPath(pathname);
}

export function requiresFullAccessBearerApiPath(
  pathname: string,
  method: string
) {
  const isRead = READ_METHODS.has(method.toUpperCase());
  return FULL_ACCESS_BEARER_API_PATHS.some(
    (entry) =>
      (entry.methods === "all" || !isRead) &&
      matchesDeclaredPath(pathname, entry)
  );
}
