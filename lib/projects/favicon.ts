/**
 * Default project icon: the favicon a repo's homepage declares, else the
 * GitHub owner's avatar. Resolved on the server so no third-party favicon
 * service ever sees which projects a user has.
 */

export type ProjectFavicon = { url: string; source: "homepage" | "owner" };

export type FaviconResolverDeps = {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  /** Throws for hosts the server must not reach (private networks). */
  assertPublicUrl: (url: string) => Promise<string>;
  /** Budget for the whole homepage fetch, redirects included. */
  timeoutMs?: number;
};

export const FAVICON_TIMEOUT_MS = 3000;
// Redirect hops are followed by hand so each target passes the public-host
// check; a chain longer than this is not a homepage worth waiting for.
const MAX_REDIRECTS = 3;
// <link rel="icon"> lives in <head>; stop reading long before the body.
const MAX_HTML_BYTES = 256 * 1024;

const LINK_TAG = /<link\b[^>]*>/gi;
const ATTRIBUTE = /([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;

/** https://github.com/<owner>.png, which GitHub redirects to the avatar. */
export function ownerAvatarUrl(owner: string) {
  return `https://github.com/${encodeURIComponent(owner)}.png`;
}

function linkAttributes(tag: string) {
  const attributes = new Map<string, string>();
  for (const match of tag.matchAll(ATTRIBUTE)) {
    attributes.set(match[1].toLowerCase(), match[2] ?? match[3] ?? match[4]);
  }
  return attributes;
}

function httpsUrl(href: string, base: string) {
  try {
    const url = new URL(href.trim(), base);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * The page's declared icon as an absolute https URL: rel="icon" (including
 * "shortcut icon") first, then apple-touch-icon.
 */
export function extractIconHref(html: string, pageUrl: string): string | null {
  let touchIcon: string | null = null;
  for (const tag of html.match(LINK_TAG) ?? []) {
    const attributes = linkAttributes(tag);
    const rel = new Set(
      (attributes.get("rel") ?? "").toLowerCase().split(/\s+/)
    );
    const href = attributes.get("href");
    if (!href) continue;
    const url = httpsUrl(href, pageUrl);
    if (!url) continue;
    if (rel.has("icon")) return url;
    if (rel.has("apple-touch-icon")) touchIcon ??= url;
  }
  return touchIcon;
}

function homepageUrl(homepage: string) {
  const trimmed = homepage.trim();
  const withScheme = /^[a-z][\d+.a-z-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  const url = new URL(withScheme);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Homepage is not a web address");
  }
  return url.toString();
}

async function readHead(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let html = "";
  let bytes = 0;
  while (bytes < MAX_HTML_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    html += decoder.decode(value, { stream: true });
    if (/<\/head>/i.test(html)) break;
  }
  await reader.cancel().catch(() => undefined);
  return html;
}

async function fetchHomepage(homepage: string, deps: FaviconResolverDeps) {
  const signal = AbortSignal.timeout(deps.timeoutMs ?? FAVICON_TIMEOUT_MS);
  let url = homepageUrl(homepage);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await deps.assertPublicUrl(url);
    const response = await deps.fetch(url, {
      redirect: "manual",
      signal,
      headers: { Accept: "text/html" },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel().catch(() => undefined);
      url = new URL(location, url).toString();
      continue;
    }
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !type.includes("html")) return null;
    return { url, html: await readHead(response) };
  }
  return null;
}

/** Never throws: any homepage failure falls back to the owner avatar. */
export async function resolveProjectFavicon(
  input: { owner: string; homepage: string | null | undefined },
  deps: FaviconResolverDeps
): Promise<ProjectFavicon> {
  const fallback: ProjectFavicon = {
    url: ownerAvatarUrl(input.owner),
    source: "owner",
  };
  if (!input.homepage?.trim()) return fallback;
  try {
    const page = await fetchHomepage(input.homepage, deps);
    const icon = page ? extractIconHref(page.html, page.url) : null;
    return icon ? { url: icon, source: "homepage" } : fallback;
  } catch {
    return fallback;
  }
}
