/** The session ⌘1–9 jumps to: the Nth entry, or none when the list is shorter. */
export function sessionAtPosition(
  ids: readonly string[],
  index: number
): string | null {
  return ids[index] ?? null;
}

/**
 * The session ⌘[ / ⌘] moves to. Stops at either end instead of wrapping, and
 * starts from the first session when the current one is not in the list.
 */
export function adjacentSession(
  ids: readonly string[],
  currentId: string | null,
  step: -1 | 1
): string | null {
  if (ids.length === 0) return null;
  const current = currentId ? ids.indexOf(currentId) : -1;
  if (current === -1) return ids[0] ?? null;
  const next = ids[current + step];
  return next ?? null;
}
