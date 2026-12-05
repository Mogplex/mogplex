import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";

test("RootRouteError renders the alert notice with the reference line and both ways out", async () => {
  const { RootRouteError } = await import("../../components/route-error");
  const html = renderToStaticMarkup(
    createElement(RootRouteError, {
      error: Object.assign(new Error("private detail"), { digest: "dig-422" }),
      retry: () => {},
    })
  );

  assert.match(
    html,
    /<section class="auth-panel" aria-labelledby="auth-title" role="alert">/
  );
  assert.match(
    html,
    /<h1 class="auth-title" id="auth-title">Something went wrong<\/h1>/
  );
  assert.match(html, /<p class="auth-code">reference · dig-422<\/p>/);
  assert.match(html, /<button[^>]*>Try again<\/button>/);
  assert.match(html, /<a[^>]*href="\/"[^>]*>Return to Mogplex<\/a>/);
  assert.match(html, /Still stuck\?/);
  assert.doesNotMatch(html, /private detail/);
});

test("RootRouteError leaves the reference line out without a digest", async () => {
  const { RootRouteError } = await import("../../components/route-error");
  const html = renderToStaticMarkup(
    createElement(RootRouteError, { error: new Error("x"), retry: () => {} })
  );
  assert.doesNotMatch(html, /auth-code/);
});

async function runPrepaintScript(options: {
  stored?: string | null;
  cookie?: string;
  systemDark: boolean;
}) {
  const { PREPAINT_THEME_SCRIPT } = await import("../../lib/theme-preferences");
  const dom = new JSDOM(
    "<!doctype html><html><head></head><body></body></html>",
    {
      runScripts: "outside-only",
      url: "https://mogplex.test/",
    }
  );
  const { window } = dom;
  if (options.stored) window.localStorage.setItem("theme", options.stored);
  if (options.cookie)
    window.document.cookie = `mogplex-theme=${options.cookie}`;
  window.matchMedia = (() => ({ matches: options.systemDark })) as never;
  window.eval(PREPAINT_THEME_SCRIPT);
  return window.document.documentElement.classList.contains("dark");
}

test("the pre-paint theme script resolves storage, then the cookie, then the system", async () => {
  assert.equal(
    await runPrepaintScript({ stored: "dark", systemDark: false }),
    true
  );
  assert.equal(
    await runPrepaintScript({
      stored: "light",
      cookie: "dark",
      systemDark: true,
    }),
    false
  );
  assert.equal(
    await runPrepaintScript({ cookie: "dark", systemDark: false }),
    true
  );
  assert.equal(
    await runPrepaintScript({ cookie: "light", systemDark: true }),
    false
  );
  assert.equal(
    await runPrepaintScript({
      stored: "system",
      cookie: "system",
      systemDark: true,
    }),
    true
  );
  // A stored "system" wins over the cookie, as in next-themes.
  assert.equal(
    await runPrepaintScript({
      stored: "system",
      cookie: "dark",
      systemDark: false,
    }),
    false
  );
  assert.equal(await runPrepaintScript({ systemDark: false }), false);
});
