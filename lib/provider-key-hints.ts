/**
 * Display hints for stored provider keys: the vendor's published, non-secret
 * prefix and the last four characters (`vck_…9c1e`, `sk-ant-…4f2a`), never
 * more. Settings rows show the hint so people can tell which key is saved
 * without revealing it.
 *
 * The prefix comes only from this allowlist of vendor prefixes; a key in any
 * other format shows `…` and its last four characters, never its first ones.
 * Longest prefixes come first so `sk-ant-` wins over `sk-`.
 */
const VENDOR_PREFIXES = [
  "sk-or-v1-",
  "sk-proj-",
  "sk-ant-",
  "sk-or-",
  "sk-",
  "vck_",
] as const;

/** Characters shown from the end of the key. */
const TAIL_LENGTH = 4;

/**
 * Shortest secret (the key without its vendor prefix) that still gets a
 * hint, so the tail is never a large share of the secret.
 */
const MIN_SECRET_LENGTH = 12;

export function providerKeyHint(key: string | null | undefined): string | null {
  const trimmed = key?.trim();
  if (!trimmed) return null;
  const prefix =
    VENDOR_PREFIXES.find((candidate) => trimmed.startsWith(candidate)) ?? "";
  if (trimmed.length - prefix.length < MIN_SECRET_LENGTH) return null;
  return `${prefix}…${trimmed.slice(-TAIL_LENGTH)}`;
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
