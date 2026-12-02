import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth";
import { getGithubAccessTokenForRepo } from "@/lib/github-access";
import {
  FAVICON_TIMEOUT_MS,
  resolveProjectFavicon,
  type ProjectFavicon,
} from "@/lib/projects/favicon";
import type { ResolvedIcon } from "@/lib/projects/icon-auto-resolve";
import { storeResolvedIcon } from "@/lib/projects/icon-store";
import { getRepoForScope } from "@/lib/repos";
import { assertSafeOutboundHttpUrlWithDns } from "@/lib/security/outbound-url";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  resolveActiveTeamCapabilities,
  TEAM_RESOURCE_WRITE_CAPABILITY,
} from "@/lib/team-capabilities";
import {
  resolveProductResourceScope,
  type ProductResourceScope,
} from "@/lib/team-resource-scope";

type RouteContext = { params: Promise<{ id: string }> };

type FaviconRepo = {
  id: string;
  user_id: string;
  full_name: string;
  github_installation_id?: number | null;
  icon_url?: string | null;
  icon_cleared?: boolean | null;
};

type RepoFaviconDeps = {
  requireUserId: typeof requireUserId;
  resolveActiveTeamCapabilities: typeof resolveActiveTeamCapabilities;
  loadRepo: (
    id: string,
    scope: ProductResourceScope
  ) => Promise<FaviconRepo | null>;
  /** The homepage GitHub reports for the repo; throws when GitHub fails. */
  loadHomepage: (repo: FaviconRepo, userId: string) => Promise<string | null>;
  resolveFavicon: (input: {
    owner: string;
    homepage: string | null;
  }) => Promise<ProjectFavicon>;
  storeIcon: (
    id: string,
    scope: ProductResourceScope,
    iconUrl: string
  ) => Promise<ResolvedIcon | null>;
};

async function defaultLoadHomepage(repo: FaviconRepo, userId: string) {
  const token = await getGithubAccessTokenForRepo(repo, userId);
  // Public repos answer without a token; private ones need the App's grant.
  const response = await fetch(
    `https://api.github.com/repos/${repo.full_name}`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(FAVICON_TIMEOUT_MS),
    }
  );
  if (!response.ok) throw new Error(`GitHub API (${response.status})`);
  const data = (await response.json()) as { homepage?: unknown };
  return typeof data.homepage === "string" && data.homepage.trim()
    ? data.homepage
    : null;
}

const defaultDeps: RepoFaviconDeps = {
  requireUserId,
  resolveActiveTeamCapabilities,
  loadRepo: (id, scope) =>
    getRepoForScope<FaviconRepo>(
      id,
      scope,
      "id, user_id, full_name, github_installation_id, icon_url, icon_cleared"
    ),
  loadHomepage: defaultLoadHomepage,
  resolveFavicon: (input) =>
    resolveProjectFavicon(input, {
      fetch: (url, init) => fetch(url, { ...init, cache: "no-store" }),
      assertPublicUrl: (url) =>
        assertSafeOutboundHttpUrlWithDns(url, "homepage"),
    }),
  storeIcon: (id, scope, iconUrl) =>
    storeResolvedIcon(supabaseAdmin, id, scope, iconUrl),
};

async function loadFaviconContext(
  deps: RepoFaviconDeps,
  req: Request,
  ctx: RouteContext
) {
  const userId = await deps.requireUserId();
  if (userId instanceof Response) return userId;

  const scopeResolution = await resolveProductResourceScope({
    request: req,
    userId,
    requiredCapability: TEAM_RESOURCE_WRITE_CAPABILITY,
    resolveActiveTeamCapabilities: deps.resolveActiveTeamCapabilities,
  });
  if (!scopeResolution.ok) {
    return NextResponse.json(
      { error: scopeResolution.error },
      { status: scopeResolution.status }
    );
  }

  const { id } = await ctx.params;
  const repo = await deps.loadRepo(id, scopeResolution.scope);
  if (!repo)
    return NextResponse.json({ error: "Repo not found" }, { status: 404 });

  const owner = repo.full_name.split("/")[0] ?? repo.full_name;
  return { userId, scope: scopeResolution.scope, repo, owner };
}

/**
 * GET — the project's default icon: its homepage favicon when GitHub reports
 * a homepage, else the owner's avatar. Backs the "Use favicon" button, which
 * fills the form; nothing is stored. Lookup failures fall back silently.
 */
export function createRepoFaviconGetHandler(
  overrides: Partial<RepoFaviconDeps> = {}
) {
  const deps = { ...defaultDeps, ...overrides };

  return async function GET(req: Request, ctx: RouteContext) {
    const context = await loadFaviconContext(deps, req, ctx);
    if (context instanceof Response) return context;

    const { repo, userId, owner } = context;
    const homepage = await deps.loadHomepage(repo, userId).catch(() => null);
    return NextResponse.json(await deps.resolveFavicon({ owner, homepage }));
  };
}

/**
 * POST — resolve and store the default icon of a repo that has none, the
 * first time its mark renders. A saved or cleared icon is returned as is,
 * so a cleared icon is never resolved again.
 */
export function createRepoFaviconPostHandler(
  overrides: Partial<RepoFaviconDeps> = {}
) {
  const deps = { ...defaultDeps, ...overrides };

  return async function POST(req: Request, ctx: RouteContext) {
    const context = await loadFaviconContext(deps, req, ctx);
    if (context instanceof Response) return context;

    const { repo, userId, owner, scope } = context;
    if (repo.icon_url || repo.icon_cleared) {
      return NextResponse.json({
        icon_url: repo.icon_url ?? null,
        icon_cleared: repo.icon_cleared === true,
      } satisfies ResolvedIcon);
    }

    // Unlike GET, a GitHub failure (often a rate limit) stores nothing: the
    // owner avatar would otherwise stick for good. The next visit retries.
    let homepage: string | null;
    try {
      homepage = await deps.loadHomepage(repo, userId);
    } catch {
      return NextResponse.json(
        { error: "Could not reach GitHub" },
        { status: 502 }
      );
    }

    // A homepage that is down, slow or refused falls back to the owner avatar
    // and that is stored on purpose: dead project homepages are common and
    // would otherwise be refetched on every visit. "Use favicon" re-resolves.
    const favicon = await deps.resolveFavicon({ owner, homepage });
    const stored = await deps.storeIcon(repo.id, scope, favicon.url);
    if (!stored)
      return NextResponse.json({ error: "Repo not found" }, { status: 404 });
    return NextResponse.json(stored);
  };
}

export const GET = createRepoFaviconGetHandler();
export const POST = createRepoFaviconPostHandler();
