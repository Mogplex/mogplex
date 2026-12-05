import assert from "node:assert/strict";
import test from "node:test";
import {
  allowsCliPatApiPath,
  allowsDelegatedInternalApiPath,
  allowsMachineApiPath,
  isPublicRoutePath,
  requiresFullAccessBearerApiPath,
} from "../../lib/auth-route-policy";

test("isPublicRoutePath preserves exact, child-path, and sibling boundary behavior", () => {
  assert.equal(isPublicRoutePath("/install.sh"), true);
  assert.equal(isPublicRoutePath("/api/auth/session"), true);
  assert.equal(isPublicRoutePath("/api/c15t/init"), true);
  assert.equal(isPublicRoutePath("/login/callback"), true);
  assert.equal(isPublicRoutePath("/login/beta"), true);
  assert.equal(isPublicRoutePath("/login/sso"), true);
  assert.equal(isPublicRoutePath("/signup"), true);
  assert.equal(isPublicRoutePath("/forgot-password"), true);
  assert.equal(isPublicRoutePath("/reset-password"), true);
  assert.equal(isPublicRoutePath("/slack/link"), true);
  assert.equal(isPublicRoutePath("/api/cli/latest/assets"), true);
  assert.equal(isPublicRoutePath("/oauth/consent"), true);
  assert.equal(isPublicRoutePath("/api/oauth/decision"), true);
  assert.equal(isPublicRoutePath("/api/v1/mogplex/mcp"), true);
  assert.equal(
    isPublicRoutePath(
      "/.well-known/oauth-protected-resource/api/v1/mogplex/mcp"
    ),
    true
  );
  assert.equal(
    isPublicRoutePath("/.well-known/oauth-authorization-server"),
    true
  );
  assert.equal(isPublicRoutePath("/.well-known/openid-configuration"), true);

  assert.equal(isPublicRoutePath("/api/health"), true);
  assert.equal(isPublicRoutePath("/api/health/details"), false);

  assert.equal(isPublicRoutePath("/install.shXXX"), false);
  assert.equal(isPublicRoutePath("/slack/link/anything"), false);
  assert.equal(isPublicRoutePath("/loginfoo"), false);
  assert.equal(isPublicRoutePath("/signupfoo"), false);
  assert.equal(isPublicRoutePath("/reset-password-extra"), false);
  assert.equal(isPublicRoutePath("/privacy-policy"), false);
  assert.equal(isPublicRoutePath("/api/agents"), false);
  assert.equal(isPublicRoutePath("/api/c15tfoo/init"), false);
  assert.equal(isPublicRoutePath("/api/v1/mogplex/mcp/servers"), false);
  assert.equal(isPublicRoutePath("/.well-knownish/metadata"), false);
});

test("isPublicRoutePath opens email unsubscribe links without opening siblings", () => {
  // Recipients and RFC 8058 one-click POSTs arrive with no session.
  assert.equal(isPublicRoutePath("/unsubscribe"), true);
  assert.equal(isPublicRoutePath("/api/unsubscribe"), true);

  assert.equal(isPublicRoutePath("/unsubscribe/all"), false);
  assert.equal(isPublicRoutePath("/unsubscribe-all"), false);
  assert.equal(isPublicRoutePath("/unsubscribes"), false);
  assert.equal(isPublicRoutePath("/api/unsubscribe/all"), false);
  assert.equal(isPublicRoutePath("/api/unsubscribe-something"), false);
  assert.equal(isPublicRoutePath("/api/unsubscribes"), false);
  assert.equal(isPublicRoutePath("/api/email/unsubscribe"), false);
});

test("allowsDelegatedInternalApiPath is limited to sandbox routes", () => {
  assert.equal(allowsDelegatedInternalApiPath("/api/sandbox"), true);
  assert.equal(
    allowsDelegatedInternalApiPath("/api/sandbox/sandbox-1/exec"),
    true
  );

  assert.equal(allowsDelegatedInternalApiPath("/api/sandboxfoo"), false);
  assert.equal(allowsDelegatedInternalApiPath("/api/settings"), false);
});

test("allowsMachineApiPath covers cron and machine entrypoints without leaking to siblings", () => {
  assert.equal(allowsMachineApiPath("/api/cron/repair-jobs"), true);
  assert.equal(allowsMachineApiPath("/api/cron/production-smoke"), true);
  assert.equal(allowsMachineApiPath("/api/agent/review"), true);
  assert.equal(allowsMachineApiPath("/api/jobs/process"), true);

  assert.equal(allowsMachineApiPath("/api/cronfoo"), false);
  assert.equal(allowsMachineApiPath("/api/agent/review/details"), false);
  assert.equal(allowsMachineApiPath("/api/jobs/process/retry"), false);
  assert.equal(allowsMachineApiPath("/api/jobs/process-extra"), false);
  assert.equal(allowsMachineApiPath("/api/sandbox"), false);
});

test("allowsCliPatApiPath keeps the PAT allowlist narrow and boundary-safe", () => {
  assert.equal(allowsCliPatApiPath("/api/settings"), true);
  assert.equal(allowsCliPatApiPath("/api/models"), true);
  assert.equal(allowsCliPatApiPath("/api/mcp-servers"), true);
  assert.equal(allowsCliPatApiPath("/api/sandbox"), true);
  assert.equal(allowsCliPatApiPath("/api/sandbox/sandbox-1/delete"), true);
  assert.equal(
    allowsCliPatApiPath("/api/cli/inference/chat/completions"),
    true
  );
  assert.equal(allowsCliPatApiPath("/api/cli/openai/chat/completions"), true);

  assert.equal(allowsCliPatApiPath("/api/models/custom"), false);
  assert.equal(
    allowsCliPatApiPath("/api/cli/inference/chat/completions/retry"),
    false
  );
  assert.equal(allowsCliPatApiPath("/api/sandboxfoo"), false);
  assert.equal(allowsCliPatApiPath("/api/skills/registry"), false);
  assert.equal(allowsCliPatApiPath("/api/cron/repair-jobs"), false);
});

test("requiresFullAccessBearerApiPath covers direct execution and settings writes", () => {
  assert.equal(requiresFullAccessBearerApiPath("/api/sandbox", "GET"), true);
  assert.equal(
    requiresFullAccessBearerApiPath("/api/sandbox/sandbox-1/delete", "POST"),
    true
  );
  assert.equal(
    requiresFullAccessBearerApiPath("/api/sandboxfoo", "POST"),
    false
  );
  assert.equal(
    requiresFullAccessBearerApiPath(
      "/api/cli/inference/chat/completions",
      "POST"
    ),
    true
  );
  assert.equal(
    requiresFullAccessBearerApiPath("/api/cli/openai/chat/completions", "POST"),
    true
  );
  assert.equal(requiresFullAccessBearerApiPath("/api/settings", "GET"), false);
  assert.equal(requiresFullAccessBearerApiPath("/api/settings", "PATCH"), true);
  assert.equal(
    requiresFullAccessBearerApiPath("/api/mcp-servers", "head"),
    false
  );
  assert.equal(
    requiresFullAccessBearerApiPath("/api/mcp-servers", "POST"),
    true
  );
  assert.equal(requiresFullAccessBearerApiPath("/api/models", "POST"), false);
});
