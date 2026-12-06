import type { EnvVarRow } from "./env-var-rows";

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

/** The env footer's status: "7 variables · 1 empty". */
export function envDraftStatus(
  rows: Pick<EnvVarRow, "key" | "value">[]
): string {
  const named = rows.filter((row) => row.key.trim());
  const empty = named.filter((row) => !row.value.trim()).length;
  const count = plural(named.length, "variable");
  return empty > 0 ? `${count} · ${empty} empty` : count;
}

/**
 * The notice under the table while names Control asked for are still empty:
 * "Control asked for RESEND_API_KEY in Rotate Resend API key in preview. The
 * session continues once it is saved." Split so the names can be set apart.
 */
export function envRequestNotice(
  emptyRequested: readonly string[],
  sessionTitle?: string
): { lead: string; names: string; rest: string } | null {
  if (emptyRequested.length === 0) return null;
  const names =
    emptyRequested.length === 1
      ? emptyRequested[0]
      : `${emptyRequested.slice(0, -1).join(", ")} and ${emptyRequested.at(-1)}`;
  const where = sessionTitle?.trim() ? ` in ${sessionTitle.trim()}` : "";
  const pronoun = emptyRequested.length === 1 ? "it is" : "they are";
  return {
    lead: "Control asked for ",
    names,
    rest: `${where}. The session continues once ${pronoun} saved.`,
  };
}

/**
 * The names Control asked for that the draft has not filled in, in the order
 * asked. It follows the names, not how a row was added, so a renamed or
 * re-added row is judged by its key, and a blank value counts as empty, as
 * the request card judges the saved project.
 */
export function unfilledRequestedNames(
  rows: Pick<EnvVarRow, "key" | "value">[],
  names: readonly string[] = []
): string[] {
  const filled = new Set(
    rows.filter((row) => row.value.trim()).map((row) => row.key.trim())
  );
  return names.filter((name) => !filled.has(name));
}
