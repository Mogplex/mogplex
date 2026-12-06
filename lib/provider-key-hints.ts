/**
 * Display hints for stored provider keys: the key's public prefix and its
 * last four characters (`vck_…9c1e`, `sk-ant-…4f2a`), never more. Settings
 * rows show the hint so people can tell which key is saved without
 * revealing it.
 */

const KNOWN_PREFIXES = ["sk-ant-", "sk-or-v1-", "sk-", "vck_"];

/** Shortest key that still gets a hint; anything shorter gets none. */
const MIN_HINT_LENGTH = 12;

export function providerKeyHint(key: string | null | undefined): string | null {
  const trimmed = key?.trim();
  if (!trimmed || trimmed.length < MIN_HINT_LENGTH) return null;
  const prefix =
    KNOWN_PREFIXES.find((candidate) => trimmed.startsWith(candidate)) ?? "";
  return `${prefix}…${trimmed.slice(-4)}`;
}

/**
 * Adds `hint` to each listed key by reading the stored secret through
 * `read`. A key that cannot be read gets a null hint rather than failing
 * the list.
 */
export async function withProviderKeyHints<Row extends { provider: string }>(
  rows: Row[],
  read: (provider: Row["provider"]) => Promise<string | null>
): Promise<Array<Row & { hint: string | null }>> {
  return Promise.all(
    rows.map(async (row) => {
      try {
        return { ...row, hint: providerKeyHint(await read(row.provider)) };
      } catch (error) {
        console.error("Provider key hint unavailable", {
          provider: row.provider,
          error: error instanceof Error ? error.message : String(error),
        });
        return { ...row, hint: null };
      }
    })
  );
}
