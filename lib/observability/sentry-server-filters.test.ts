import type * as Sentry from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { SCOPE_LAYOUT_MISSING_HEADERS_ERROR } from "@/lib/scope-errors";
import {
  beforeSendServerEvent,
  isDevelopmentHttpAbortEvent,
  isForgedServerActionEvent,
  isVercelSuspenseCacheScopeHeaderEvent,
  SENTRY_SERVER_IGNORE_SPANS,
} from "./sentry-server-filters";

function serverEvent(input: {
  environment?: string;
  value: string;
  filename?: string;
  headers?: Record<string, string>;
  scopedRender?: boolean;
}): Sentry.Event {
  return {
    environment: input.environment,
    request: input.headers ? { headers: input.headers } : undefined,
    contexts: input.scopedRender
      ? {
          nextjs: {
            request_path: "/monitoring",
            router_kind: "App Router",
            router_path: "/[scope]",
            route_type: "render",
          },
        }
      : undefined,
    exception: {
      values: [
        {
          type: "Error",
          value: input.value,
          mechanism: input.scopedRender
            ? {
                handled: false,
                type: "auto.function.nextjs.on_request_error",
              }
            : undefined,
          stacktrace: input.filename
            ? { frames: [{ filename: input.filename }] }
            : undefined,
        },
      ],
    },
  };
}

describe("beforeSendServerEvent", () => {
  it("drops development Node HTTP socket aborts", () => {
    const event = serverEvent({
      environment: "development",
      value: "aborted",
      filename: "node:_http_server",
    });

    expect(isDevelopmentHttpAbortEvent(event)).toBe(true);
    expect(beforeSendServerEvent(event)).toBeNull();
  });

  it("keeps production abort events and unrelated development exceptions", () => {
    const productionAbort = serverEvent({
      environment: "production",
      value: "aborted",
      filename: "node:_http_server",
    });
    const developmentError = serverEvent({
      environment: "development",
      value: "database unavailable",
      filename: "app/api/jobs/route.ts",
    });

    expect(isDevelopmentHttpAbortEvent(productionAbort)).toBe(false);
    expect(beforeSendServerEvent(productionAbort)).toBe(productionAbort);
    expect(isDevelopmentHttpAbortEvent(developmentError)).toBe(false);
    expect(beforeSendServerEvent(developmentError)).toBe(developmentError);
  });

  it("drops the exact production Suspense Cache event signature", () => {
    const event = serverEvent({
      environment: "production",
      value: SCOPE_LAYOUT_MISSING_HEADERS_ERROR,
      scopedRender: true,
      headers: {
        "X-Vercel-Sc-Headers": "[Filtered]",
        "X-Vercel-Sc-Host": "iad1.suspense-cache.vercel-infra.com",
      },
    });

    expect(isVercelSuspenseCacheScopeHeaderEvent(event)).toBe(true);
    expect(beforeSendServerEvent(event)).toBeNull();
  });

  it("keeps matcher regressions, client-like spoof attempts, and unrelated errors", () => {
    const matcherRegression = serverEvent({
      environment: "production",
      value: SCOPE_LAYOUT_MISSING_HEADERS_ERROR,
      scopedRender: true,
    });
    const clientLikeSpoof = serverEvent({
      environment: "production",
      value: SCOPE_LAYOUT_MISSING_HEADERS_ERROR,
      headers: {
        "x-vercel-sc-headers": "spoofed",
        "x-vercel-sc-host": "iad1.suspense-cache.vercel-infra.com",
      },
    });
    const unrelatedCacheError = serverEvent({
      environment: "production",
      value: "database unavailable",
      scopedRender: true,
      headers: {
        "x-vercel-sc-headers": "[Filtered]",
        "x-vercel-sc-host": "iad1.suspense-cache.vercel-infra.com",
      },
    });
    const incompleteCacheMarker = serverEvent({
      environment: "production",
      value: SCOPE_LAYOUT_MISSING_HEADERS_ERROR,
      scopedRender: true,
      headers: {
        "x-vercel-sc-host": "iad1.suspense-cache.vercel-infra.com",
      },
    });

    for (const event of [
      matcherRegression,
      clientLikeSpoof,
      unrelatedCacheError,
      incompleteCacheMarker,
    ]) {
      expect(isVercelSuspenseCacheScopeHeaderEvent(event)).toBe(false);
      expect(beforeSendServerEvent(event)).toBe(event);
    }
  });
});

// MOGPLEX-1C: scanners POST a Next-Action header to pages that define no
// Server Action. Next.js rejects the request itself and reports it through
// onRequestError.
function nextRequestEvent(input: {
  value: string;
  method: string;
  routeType?: string;
  mechanism?: string;
  routerPath?: string;
  routerKind?: string;
}): Sentry.Event {
  const routerPath = input.routerPath ?? "/login/page";
  const requestPath = routerPath.replace(/\/?page$/, "") || "/";
  return {
    environment: "production",
    request: { method: input.method, url: `https://mogplex.com${requestPath}` },
    contexts: {
      nextjs: {
        request_path: requestPath,
        router_kind: input.routerKind ?? "App Router",
        router_path: routerPath,
        route_type: input.routeType ?? "render",
      },
    },
    exception: {
      values: [
        {
          type: "Error",
          value: input.value,
          mechanism: {
            handled: false,
            type: input.mechanism ?? "auto.function.nextjs.on_request_error",
          },
        },
      ],
    },
  };
}

const MISSING_ACTION =
  "Failed to find Server Action. This request might be from an older or newer deployment.\nRead more: https://nextjs.org/docs/messages/failed-to-find-server-action";
// Next 16.4.5 names the action ID in the message.
const MISSING_NAMED_ACTION =
  'Failed to find Server Action "7f3a9c". This request might be from an older or newer deployment.\nRead more: https://nextjs.org/docs/messages/failed-to-find-server-action';
const BAD_ROUTER_STATE =
  "The router state header was sent but could not be parsed.";

describe("isForgedServerActionEvent", () => {
  it("should drop Next.js rejections of forged page requests", () => {
    const missingAction = nextRequestEvent({
      value: MISSING_ACTION,
      method: "POST",
    });
    const missingNamedAction = nextRequestEvent({
      value: MISSING_NAMED_ACTION,
      method: "POST",
      routerPath: "/page",
    });
    for (const event of [missingAction, missingNamedAction]) {
      expect(isForgedServerActionEvent(event)).toBe(true);
      expect(beforeSendServerEvent(event)).toBeNull();
    }
  });

  it("should keep the same messages when Next.js did not reject a page request", () => {
    const capturedByApp = nextRequestEvent({
      value: MISSING_ACTION,
      method: "POST",
      mechanism: "generic",
    });
    const fromRouteHandler = nextRequestEvent({
      value: MISSING_NAMED_ACTION,
      method: "POST",
      routeType: "route",
    });
    const appRenderError = nextRequestEvent({
      value: "Failed to load the workspace",
      method: "GET",
    });
    // A page that defines Server Actions: a missing action there may be a
    // real deploy or manifest bug.
    const pageWithActions = nextRequestEvent({
      value: MISSING_NAMED_ACTION,
      method: "POST",
      routerPath: "/unsubscribe/page",
    });
    const pagesRouter = nextRequestEvent({
      value: MISSING_NAMED_ACTION,
      method: "POST",
      routerPath: "/page",
      routerKind: "Pages Router",
    });
    // MOGPLEX-22's message can come from a real stale tab during version
    // skew (vercel/next.js#92907), so it is never dropped.
    const badRouterState = nextRequestEvent({
      value: BAD_ROUTER_STATE,
      method: "GET",
      routerPath: "/page",
    });
    const reachedActionHandling = nextRequestEvent({
      value: MISSING_NAMED_ACTION,
      method: "POST",
      routeType: "action",
    });

    for (const event of [
      capturedByApp,
      fromRouteHandler,
      appRenderError,
      pageWithActions,
      pagesRouter,
      badRouterState,
      reachedActionHandling,
    ]) {
      expect(isForgedServerActionEvent(event)).toBe(false);
      expect(beforeSendServerEvent(event)).toBe(event);
    }
  });
});

it("ignores only raw PostgreSQL connection lifecycle spans", () => {
  expect(SENTRY_SERVER_IGNORE_SPANS).toEqual([
    { op: "db", name: "pg.connect" },
  ]);

  const [filter] = SENTRY_SERVER_IGNORE_SPANS;
  const ignored = [
    { op: "db", name: "pg.connect" },
    { op: "db", name: "pg-pool.connect" },
    { op: "db", name: "select agents.* from agents" },
    { op: "http.client", name: "pg.connect" },
  ].filter((span) => span.op === filter.op && span.name === filter.name);

  expect(ignored).toEqual([{ op: "db", name: "pg.connect" }]);
});
