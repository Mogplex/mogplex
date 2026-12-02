import assert from "node:assert/strict";
import test from "node:test";
import { NextResponse } from "next/server";

async function loadFaviconRoute() {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
  return import("../../app/api/repos/[id]/favicon/route");
}

const UNSET_REPO = {
  id: "repo-1",
  user_id: "user-123",
  full_name: "acme/widgets",
  github_installation_id: null,
  icon_url: null,
  icon_cleared: false,
};

function postRequest(id = "repo-1") {
  return [
    new Request(`http://localhost/api/repos/${id}/favicon`, { method: "POST" }),
    { params: Promise.resolve({ id }) },
  ] as const;
}

test("POST /api/repos/[id]/favicon resolves and stores the favicon for a repo with no icon", async () => {
  const { createRepoFaviconPostHandler } = await loadFaviconRoute();
  const stored: unknown[] = [];
  const handler = createRepoFaviconPostHandler({
    requireUserId: async () => "user-123",
    loadRepo: async () => UNSET_REPO,
    loadHomepage: async () => "https://acme.dev",
    resolveFavicon: async () => ({
      url: "https://acme.dev/icon.svg",
      source: "homepage",
    }),
    storeIcon: async (id, _scope, url) => {
      stored.push({ id, url });
      return { icon_url: url, icon_cleared: false };
    },
  });

  const response = await handler(...postRequest());

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    icon_url: "https://acme.dev/icon.svg",
    icon_cleared: false,
  });
  assert.deepEqual(stored, [
    { id: "repo-1", url: "https://acme.dev/icon.svg" },
  ]);
});

test("POST /api/repos/[id]/favicon never resolves for a cleared icon", async () => {
  const { createRepoFaviconPostHandler } = await loadFaviconRoute();
  let resolved = false;
  let stored = false;
  const handler = createRepoFaviconPostHandler({
    requireUserId: async () => "user-123",
    loadRepo: async () => ({ ...UNSET_REPO, icon_cleared: true }),
    loadHomepage: async () => {
      resolved = true;
      return null;
    },
    storeIcon: async () => {
      stored = true;
      return null;
    },
  });

  const response = await handler(...postRequest());

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    icon_url: null,
    icon_cleared: true,
  });
  assert.equal(resolved, false);
  assert.equal(stored, false);
});

test("POST /api/repos/[id]/favicon stores nothing when GitHub cannot be reached", async () => {
  const { createRepoFaviconPostHandler } = await loadFaviconRoute();
  let stored = false;
  const handler = createRepoFaviconPostHandler({
    requireUserId: async () => "user-123",
    loadRepo: async () => UNSET_REPO,
    loadHomepage: async () => {
      throw new Error("GitHub API (403)");
    },
    storeIcon: async () => {
      stored = true;
      return null;
    },
  });

  const response = await handler(...postRequest());

  // A rate limit must not pin the owner avatar for good; the next visit retries.
  assert.equal(response.status, 502);
  assert.equal(stored, false);
});

test("POST /api/repos/[id]/favicon returns 404 for a repo outside the scope", async () => {
  const { createRepoFaviconPostHandler } = await loadFaviconRoute();
  const handler = createRepoFaviconPostHandler({
    requireUserId: async () => "user-123",
    loadRepo: async () => null,
  });

  const response = await handler(...postRequest());

  assert.equal(response.status, 404);
});

test("POST /api/repos/[id]/favicon rejects signed-out callers", async () => {
  const { createRepoFaviconPostHandler } = await loadFaviconRoute();
  let loaded = false;
  const handler = createRepoFaviconPostHandler({
    requireUserId: async () =>
      NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    loadRepo: async () => {
      loaded = true;
      return UNSET_REPO;
    },
  });

  const response = await handler(...postRequest());

  assert.equal(response.status, 401);
  assert.equal(loaded, false);
});
