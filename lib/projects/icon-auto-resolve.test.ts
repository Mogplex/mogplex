import { describe, expect, it } from "vitest";
import {
  createIconAutoResolver,
  iconAutoResolveState,
  type ResolvedIcon,
} from "./icon-auto-resolve";

type Deferred = {
  promise: Promise<ResolvedIcon | null>;
  resolve: (value: ResolvedIcon | null) => void;
  reject: (error: Error) => void;
};

function deferred(): Deferred {
  let resolve!: Deferred["resolve"];
  let reject!: Deferred["reject"];
  const promise = new Promise<ResolvedIcon | null>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function harness(failures?: Set<string>) {
  const requests: string[] = [];
  const pending: Deferred[] = [];
  const stored: Array<{ repoId: string; icon: ResolvedIcon }> = [];
  const resolver = createIconAutoResolver({
    request: (repoId) => {
      requests.push(repoId);
      const next = deferred();
      pending.push(next);
      return next.promise;
    },
    onStored: (repoId, icon) => stored.push({ repoId, icon }),
    failures,
  });
  return { resolver, requests, pending, stored };
}

const unset = { id: "repo-1", icon_url: null, icon_cleared: false };

describe("iconAutoResolveState", () => {
  it("should read a repo with no icon and no clear as unset", () => {
    expect(iconAutoResolveState(unset)).toBe("unset");
    expect(iconAutoResolveState({ id: "r" })).toBe("unset");
  });

  it("should read a saved icon as stored and a cleared icon as cleared", () => {
    expect(
      iconAutoResolveState({ ...unset, icon_url: "https://acme.dev/i.png" })
    ).toBe("stored");
    expect(iconAutoResolveState({ ...unset, icon_cleared: true })).toBe(
      "cleared"
    );
  });
});

describe("createIconAutoResolver", () => {
  it("should move an unset repo through resolving to stored with one request", async () => {
    const { resolver, requests, pending, stored } = harness();

    resolver.ensure(unset);
    expect(resolver.status("repo-1")).toBe("resolving");
    // Sidebar, picker and breadcrumb render the same repo at once.
    resolver.ensure(unset);
    resolver.ensure(unset);
    expect(requests).toEqual(["repo-1"]);

    pending[0].resolve({
      icon_url: "https://acme.dev/icon.svg",
      icon_cleared: false,
    });
    await pending[0].promise;
    await Promise.resolve();

    expect(resolver.status("repo-1")).toBe("stored");
    expect(stored).toEqual([
      {
        repoId: "repo-1",
        icon: { icon_url: "https://acme.dev/icon.svg", icon_cleared: false },
      },
    ]);
    resolver.ensure(unset);
    expect(requests).toEqual(["repo-1"]);
  });

  it("should never request an icon for a cleared repo", () => {
    const { resolver, requests } = harness();

    resolver.ensure({ ...unset, icon_cleared: true });
    resolver.ensure({ ...unset, icon_cleared: true });

    expect(requests).toEqual([]);
    expect(resolver.status("repo-1")).toBe("idle");
  });

  it("should never request an icon for a repo that already has one", () => {
    const { resolver, requests } = harness();

    resolver.ensure({ ...unset, icon_url: "https://acme.dev/i.png" });

    expect(requests).toEqual([]);
  });

  it("should keep the dot and not retry in this session when resolution fails", async () => {
    const { resolver, requests, pending, stored } = harness();

    resolver.ensure(unset);
    pending[0].reject(new Error("502"));
    await pending[0].promise.catch(() => undefined);
    await Promise.resolve();

    expect(resolver.status("repo-1")).toBe("failed");
    resolver.ensure(unset);
    expect(requests).toEqual(["repo-1"]);
    expect(stored).toEqual([]);
  });

  it("should not store anything when the server reports the icon was cleared meanwhile", async () => {
    const { resolver, pending, stored } = harness();

    resolver.ensure(unset);
    pending[0].resolve({ icon_url: null, icon_cleared: true });
    await pending[0].promise;
    await Promise.resolve();

    expect(stored).toEqual([
      { repoId: "repo-1", icon: { icon_url: null, icon_cleared: true } },
    ]);
    expect(resolver.status("repo-1")).toBe("stored");
  });

  it("should not retry a failed lookup on the next page load in the same session", async () => {
    // The session store outlives one resolver, as sessionStorage outlives a page.
    const failures = new Set<string>();
    const firstPage = harness(failures);
    firstPage.resolver.ensure(unset);
    firstPage.pending[0].reject(new Error("502"));
    await firstPage.pending[0].promise.catch(() => undefined);
    await Promise.resolve();

    const nextPage = harness(failures);
    nextPage.resolver.ensure(unset);

    expect(nextPage.requests).toEqual([]);
    expect(nextPage.resolver.status("repo-1")).toBe("failed");
  });
});
