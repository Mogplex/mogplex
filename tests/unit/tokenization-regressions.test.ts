import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const dashboardStylesUrl = new URL("../../app/dashboard.css", import.meta.url);
const globalsUrl = new URL("../../app/globals.css", import.meta.url);
const globalErrorUrl = new URL("../../app/global-error.tsx", import.meta.url);
const monacoPaneUrl = new URL(
  "../../components/monaco-pane.tsx",
  import.meta.url
);
const asciiHeroUrl = new URL(
  "../../components/marketing/ascii-hero.tsx",
  import.meta.url
);
const dashboardLayoutUrl = new URL(
  "../../components/dashboard-shell.tsx",
  import.meta.url
);
const topBarUrl = new URL("../../components/top-bar.tsx", import.meta.url);
const statusBarUrl = new URL(
  "../../components/status-bar.tsx",
  import.meta.url
);
const appSidebarUrl = new URL(
  "../../components/app-sidebar.tsx",
  import.meta.url
);

test("tokenized shadows preserve semantic shadow tokens", async () => {
  const globals = await readFile(globalsUrl, "utf8");
  const theme = await readFile(
    new URL("../../app/tailwind-theme.css", import.meta.url),
    "utf8"
  );

  assert.match(
    globals,
    /--app-shadow-card: 0 12px 30px oklch\(10\.88% 0\.006 132 \/ 12%\);/
  );
  assert.match(
    globals,
    /--app-shadow-panel: 0 18px 50px oklch\(10\.88% 0\.006 132 \/ 14%\);/
  );
  assert.match(theme, /--shadow-app-card: var\(--app-shadow-card\)/);
  assert.match(theme, /--shadow-app-panel: var\(--app-shadow-panel\)/);
});

test("global error sets the theme scope before first paint", async () => {
  const globalError = await readFile(globalErrorUrl, "utf8");

  // The boundary replaces the root layout, so it owns the theme class: an
  // inline script in <head> resolves it before paint instead of a forced
  // "dark" that was wrong for light users.
  assert.match(globalError, /<html lang="en" suppressHydrationWarning>/);
  assert.match(
    globalError,
    /<script dangerouslySetInnerHTML=\{\{ __html: PREPAINT_THEME_SCRIPT \}\} \/>/
  );
  assert.match(globalError, /import "\.\/globals\.css";/);
});

test("Monaco and ASCII token failures surface visible component errors", async () => {
  const [monacoPane, asciiHero] = await Promise.all([
    readFile(monacoPaneUrl, "utf8"),
    readFile(asciiHeroUrl, "utf8"),
  ]);

  assert.match(monacoPane, /void init\(\)\.catch\(/);
  assert.doesNotMatch(monacoPane, /^\s*init\(\)\s*$/m);
  assert.doesNotMatch(monacoPane, /void applyMonacoTheme\(themeMode\)\.then/);
  assert.match(
    asciiHero,
    /if \(!backgroundColor \|\| !foregroundColor\) \{[\s\S]*setUnsupported\(true\)/
  );
});

test("highlight.js built-ins retain their distinct fuchsia token", async () => {
  const globals = await readFile(globalsUrl, "utf8");

  assert.match(globals, /--accent-fuchsia: oklch\(74\.01% 0\.1732 327\.29\);/);
  assert.match(
    globals,
    /\.hljs-built_in \{\s*color: var\(--accent-fuchsia\);\s*\}/
  );
});

test("application theme tokens carry the Mogplex paper and neutral primary roles", async () => {
  const globals = await readFile(globalsUrl, "utf8");

  assert.match(globals, /--neutral-1: oklch\(96\.88% 0\.007 96\);/);
  assert.match(globals, /--background: var\(--neutral-1\);/);
  assert.match(globals, /--primary: #121826;\s*--primary-foreground: #fff;/);
  assert.match(globals, /--primary: #e5e5e6;\s*--primary-foreground: #08090a;/);
  assert.match(globals, /--ring: var\(--foreground\);/);
  assert.match(
    globals,
    /::selection \{\s*background: color-mix\(in lch, var\(--foreground\), transparent 80%\);/
  );
});

// D1 (2026-12-05): no orange anywhere in the app. Marketing keeps its own
// tokens in components/marketing and is checked by its own suite.
const appTokenFiles = [
  "../../app/globals.css",
  "../../app/dashboard.css",
  "../../app/tailwind-theme.css",
  "../../app/app-kit.css",
  "../../components/control/sandbox-card.tsx",
  "../../components/control/control-top-bar-dialogs.tsx",
  "../../components/ai-elements/schema-display.tsx",
  "../../components/ai-elements/tool.tsx",
];

// oklch() with real chroma and a hue between red-orange and yellow-orange.
const orangeOklch =
  /oklch\(\s*[\d.]+%?\s+0\.(?:0[5-9]|[1-9])\d*\s+[3-5]\d(?:\.\d+)?\s*[/)]/;

test("app theme files carry no orange accent", async () => {
  for (const relative of appTokenFiles) {
    const source = await readFile(new URL(relative, import.meta.url), "utf8");
    assert.doesNotMatch(
      source,
      /brand-accent/,
      `${relative} still reads brand-accent`
    );
    assert.doesNotMatch(
      source,
      /#ff4b00/i,
      `${relative} still carries #ff4b00`
    );
    // dashboard.css legitimately names orange classes to remap them to amber.
    if (relative.endsWith(".tsx")) {
      assert.doesNotMatch(
        source,
        /\borange-\d/,
        `${relative} uses a Tailwind orange utility`
      );
    }
    assert.doesNotMatch(
      source,
      orangeOklch,
      `${relative} carries an orange oklch()`
    );
  }
});

test("dashboard chrome exposes the branded shell and compact navigation mark", async () => {
  const [globals, dashboardLayout, topBar, statusBar, appSidebar] =
    await Promise.all([
      readFile(dashboardStylesUrl, "utf8"),
      readFile(dashboardLayoutUrl, "utf8"),
      readFile(topBarUrl, "utf8"),
      readFile(statusBarUrl, "utf8"),
      readFile(appSidebarUrl, "utf8"),
    ]);

  assert.match(dashboardLayout, /className="app-shell /);
  assert.match(dashboardLayout, /className="app-shell-content /);
  assert.match(topBar, /className="app-topbar /);
  assert.match(statusBar, /"app-statusbar /);
  assert.match(dashboardLayout, /<AppSidebar \/>/);
  // The brand mark lives in the window chrome and stays inside the app:
  // it links to the scoped control route, never the marketing homepage.
  assert.match(dashboardLayout, /import \{ MogplexMark \}/);
  assert.match(dashboardLayout, /scopedHref\(scope, "\/control"\)/);
  assert.match(appSidebar, /data-testid="app-sidebar"/);
  // The sidebar is a fixed 244px (64px rail); there is no drag resizer.
  assert.doesNotMatch(appSidebar, /app-sidebar-resizer/);
  assert.match(appSidebar, /data-testid="app-sidebar-toggle"/);
  assert.match(appSidebar, /data-compact=\{compact \? "true" : "false"\}/);
  assert.match(appSidebar, /app-nav-\$\{item\.id\}/);
  assert.match(globals, /\.app-sidebar-link\[aria-current="page"\]/);
  assert.match(globals, /\.app-sidebar\[data-compact="true"\]/);
});
