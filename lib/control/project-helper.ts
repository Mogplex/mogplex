import { formatAge } from "./session-presentation";

/**
 * The new-session project helper: the default branch, then how long ago the
 * project's last session moved (`main · last session 12m ago`).
 */
export function projectHelperText(
  branch: string | null,
  lastSessionAt: string | null,
  now = Date.now()
): string | null {
  const parts = [
    branch,
    lastSessionAt ? `last session ${formatAge(lastSessionAt, now)}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** The newest `updated_at` per repo, for {@link projectHelperText}. */
export function lastSessionByRepo(
  sessions: ReadonlyArray<{ repo_id?: string | null; updated_at: string }>
): Map<string, string> {
  const latest = new Map<string, string>();
  for (const session of sessions) {
    if (!session.repo_id) continue;
    const current = latest.get(session.repo_id);
    if (!current || Date.parse(session.updated_at) > Date.parse(current))
      latest.set(session.repo_id, session.updated_at);
  }
  return latest;
}
