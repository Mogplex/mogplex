import { describe, expect, it } from "vitest";
import {
  extractIconHref,
  ownerAvatarUrl,
  resolveProjectFavicon,
  type FaviconResolverDeps,
} from "./favicon";

const allowAll = async (url: string) => url;

function htmlResponse(body: string, init: ResponseInit = {}) {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
    ...init,
  });
}

function deps(
  fetchImpl: FaviconResolverDeps["fetch"],
  overrides: Partial<FaviconResolverDeps> = {}
): FaviconResolverDeps {
  return { fetch: fetchImpl, assertPublicUrl: allowAll, ...overrides };
}

describe("extractIconHref", () => {
  it("should resolve a relative rel=icon href against the page URL", () => {
    const html = `<html><head>
      <link rel="stylesheet" href="/app.css">
      <link rel="icon" type="image/svg+xml" href="/brand/icon.svg">
    </head></html>`;
    expect(extractIconHref(html, "https://acme.dev/docs/")).toBe(
      "https://acme.dev/brand/icon.svg"
    );
  });

  it("should prefer rel=icon over apple-touch-icon and accept shortcut icon", () => {
    const html = `<link rel='apple-touch-icon' href='/apple.png'>
      <link href="https://cdn.acme.dev/favicon.ico" rel="shortcut icon">`;
    expect(extractIconHref(html, "https://acme.dev")).toBe(
      "https://cdn.acme.dev/favicon.ico"
    );
  });

  it("should fall back to apple-touch-icon when no rel=icon exists", () => {
    expect(
      extractIconHref(
        `<link rel="apple-touch-icon" href="/apple.png">`,
        "https://acme.dev"
      )
    ).toBe("https://acme.dev/apple.png");
  });

  it("should ignore icons that are not served over https", () => {
    const html = `<link rel="icon" href="http://acme.dev/favicon.ico">
      <link rel="icon" href="data:image/png;base64,AAAA">`;
    expect(extractIconHref(html, "https://acme.dev")).toBeNull();
  });
});

describe("resolveProjectFavicon", () => {
  it("should return the homepage's rel=icon when GitHub reports a homepage", async () => {
    const requested: string[] = [];
    const result = await resolveProjectFavicon(
      { owner: "acme", homepage: "acme.dev" },
      deps(async (input) => {
        requested.push(String(input));
        return htmlResponse(`<link rel="icon" href="/favicon.svg">`);
      })
    );
    expect(requested).toEqual(["https://acme.dev/"]);
    expect(result).toEqual({
      url: "https://acme.dev/favicon.svg",
      source: "homepage",
    });
  });

  it("should use the owner avatar when the repo has no homepage", async () => {
    let fetched = false;
    const result = await resolveProjectFavicon(
      { owner: "acme", homepage: null },
      deps(async () => {
        fetched = true;
        return htmlResponse("");
      })
    );
    expect(fetched).toBe(false);
    expect(result).toEqual({
      url: "https://github.com/acme.png",
      source: "owner",
    });
  });

  it("should fall back to the owner avatar when the homepage times out", async () => {
    const result = await resolveProjectFavicon(
      { owner: "acme", homepage: "https://slow.acme.dev" },
      deps(
        (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(init.signal?.reason)
            );
          }),
        { timeoutMs: 20 }
      )
    );
    expect(result).toEqual({
      url: "https://github.com/acme.png",
      source: "owner",
    });
    expect(ownerAvatarUrl("a b")).toBe("https://github.com/a%20b.png");
  });

  it("should fall back to the owner avatar when the homepage has no icon link", async () => {
    const result = await resolveProjectFavicon(
      { owner: "acme", homepage: "https://acme.dev" },
      deps(async () => htmlResponse("<html><head></head></html>"))
    );
    expect(result.source).toBe("owner");
  });

  it("should refuse to follow a redirect to a private host", async () => {
    const result = await resolveProjectFavicon(
      { owner: "acme", homepage: "https://acme.dev" },
      deps(
        async () =>
          new Response(null, {
            status: 302,
            // eslint-disable-next-line sonarjs/no-clear-text-protocols -- rejection-path fixture
            headers: { location: "http://169.254.169.254/latest" },
          }),
        {
          assertPublicUrl: async (url) => {
            if (url.includes("169.254")) throw new Error("private");
            return url;
          },
        }
      )
    );
    expect(result.source).toBe("owner");
  });

  it("should follow a public redirect and resolve icons against the final URL", async () => {
    const result = await resolveProjectFavicon(
      { owner: "acme", homepage: "https://acme.dev" },
      deps(async (input) =>
        String(input) === "https://acme.dev/"
          ? new Response(null, {
              status: 301,
              headers: { location: "https://www.acme.dev/home/" },
            })
          : htmlResponse(`<link rel="icon" href="icon.png">`)
      )
    );
    expect(result.url).toBe("https://www.acme.dev/home/icon.png");
  });
});
