/**
 * The main e2e server runs with `MOGPLEX_LEGACY_WORKSPACE=on` so the legacy
 * workspace suites keep exercising that route. playwright.config.ts starts a
 * second server on the next port, from the same build, with the flag off: the
 * production default. Point a spec at it with `test.use({ baseURL })`.
 */
export const legacyWorkspaceOffURL = `http://localhost:${
  Number(process.env.PLAYWRIGHT_PORT || 3000) + 1
}`;
