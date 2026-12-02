import assert from "node:assert/strict";
import test from "node:test";
import { NextResponse } from "next/server";

function setTestEnv() {
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
}

async function loadFaviconRoute() {
  setTestEnv();
  return import("../../app/api/repos/[id]/favicon/route");
}

async function loadReposRoute() {
  setTestEnv();
  return import("../../app/api/repos/route");
}

const REPO = {
  id: "repo-1",
  user_id: "user-123",
  full_name: "acme/widgets",
  github_installation_id: null,
};

function faviconRequest(id = "repo-1") {
  return [
    new Request(`http://localhost/api/repos/${id}/favicon`),
    { params: Promise.resolve({ id }) },
  ] as const;
}

test("GET /api/repos/[id]/favicon resolves from the GitHub homepage", async () => {
  const { createRepoFaviconGetHandler } = await loadFaviconRoute();
  const resolved: unknown[] = [];
  const handler = createRepoFaviconGetHandler({
    requireUserId: async () => "user-123",
    loadRepo: async () => REPO,
    loadHomepage: async () => "https://acme.dev",
    resolveFavicon: async (input) => {
      resolved.push(input);
      return { url: "https://acme.dev/icon.svg", source: "homepage" };
    },
  });

  const response = await handler(...faviconRequest());

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    url: "https://acme.dev/icon.svg",
    source: "homepage",
  });
  assert.deepEqual(resolved, [{ owner: "acme", homepage: "https://acme.dev" }]);
});

test("GET /api/repos/[id]/favicon falls back to the owner when GitHub is unreachable", async () => {
  const { createRepoFaviconGetHandler } = await loadFaviconRoute();
  const handler = createRepoFaviconGetHandler({
    requireUserId: async () => "user-123",
    loadRepo: async () => REPO,
    loadHomepage: async () => {
      throw new Error("GitHub API (502)");
    },
  });

  const response = await handler(...faviconRequest());

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    url: "https://github.com/acme.png",
    source: "owner",
  });
});

test("GET /api/repos/[id]/favicon returns 404 for a repo outside the scope", async () => {
  const { createRepoFaviconGetHandler } = await loadFaviconRoute();
  const handler = createRepoFaviconGetHandler({
    requireUserId: async () => "user-123",
    loadRepo: async () => null,
  });

  const response = await handler(...faviconRequest());

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Repo not found" });
});

test("GET /api/repos/[id]/favicon rejects signed-out callers", async () => {
  const { createRepoFaviconGetHandler } = await loadFaviconRoute();
  let loaded = false;
  const handler = createRepoFaviconGetHandler({
    requireUserId: async () =>
      NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    loadRepo: async () => {
      loaded = true;
      return REPO;
    },
  });

  const response = await handler(...faviconRequest());

  assert.equal(response.status, 401);
  assert.equal(loaded, false);
});

function patchRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/repos", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("PATCH /api/repos saves the accent colour and icon", async () => {
  const { createReposPatchHandler } = await loadReposRoute();
  const updates: Record<string, unknown>[] = [];
  const handler = createReposPatchHandler({
    requireUserId: async () => "user-123",
    updateRepo: async (_id, _scope, patch) => {
      updates.push(patch);
      return { data: { id: "repo-1", ...patch }, error: null };
    },
    countGithubInstallations: async () => 0,
  });

  const response = await handler(
    patchRequest({
      id: "repo-1",
      accent_color: "#A1B2C3",
      icon_url: "https://github.com/acme.png",
    })
  );

  assert.equal(response.status, 200);
  assert.deepEqual(updates, [
    {
      accent_color: "#a1b2c3",
      icon_url: "https://github.com/acme.png",
      icon_cleared: false,
    },
  ]);
  assert.equal((await response.json()).accent_color, "#a1b2c3");
});

test("PATCH /api/repos rejects an icon URL that is not https", async () => {
  const { createReposPatchHandler } = await loadReposRoute();
  let updated = false;
  const handler = createReposPatchHandler({
    requireUserId: async () => "user-123",
    updateRepo: async () => {
      updated = true;
      return { data: null, error: null };
    },
  });

  const response = await handler(
    // eslint-disable-next-line no-script-url -- rejection-path fixture
    patchRequest({ id: "repo-1", icon_url: "javascript:alert(1)" })
  );

  assert.equal(response.status, 400);
  assert.equal(updated, false);
  assert.deepEqual(await response.json(), {
    error: "Icon URL must start with https://.",
  });
});
