import { withProviderKeyHints } from "@/lib/provider-key-hints";
import { listTeamKeyUpdaters } from "@/lib/team-key-updaters";
import { getTeamProviderKey, listTeamProviderKeys } from "@/lib/vault";

/**
 * The audit event is written just after the key is stored. An event from
 * well before the key's own `updated_at` belongs to an earlier save (the
 * latest save's audit write failed), so the latest saver is unknown rather
 * than the previous one.
 */
const SAVE_AUDIT_SKEW_MS = 60_000;

function saverOfLatestSave(
  keyUpdatedAt: string,
  updater: { updatedAt: string; updatedBy: string | null } | undefined
): string | null {
  if (!updater) return null;
  const keyTime = Date.parse(keyUpdatedAt);
  const eventTime = Date.parse(updater.updatedAt);
  if (Number.isNaN(keyTime) || Number.isNaN(eventTime)) return null;
  return eventTime >= keyTime - SAVE_AUDIT_SKEW_MS ? updater.updatedBy : null;
}

type DescribeTeamKeysDeps = {
  listKeys: typeof listTeamProviderKeys;
  readKey: typeof getTeamProviderKey;
  listUpdaters: (teamId: string) => ReturnType<typeof listTeamKeyUpdaters>;
};

/**
 * The team keys list for Settings: each key with its prefix-and-last-four
 * hint and who last saved it (from the audit log). A failed updater lookup
 * leaves `updated_by` empty instead of failing the list. Callers must have
 * checked team membership first.
 */
export function createDescribeTeamKeys(
  overrides: Partial<DescribeTeamKeysDeps> = {}
) {
  const deps: DescribeTeamKeysDeps = {
    listKeys: listTeamProviderKeys,
    readKey: getTeamProviderKey,
    listUpdaters: (teamId) => listTeamKeyUpdaters(teamId),
    ...overrides,
  };
  return async function describeTeamKeys(teamId: string) {
    const [keys, updaters] = await Promise.all([
      deps.listKeys(teamId),
      deps.listUpdaters(teamId).catch((error: unknown) => {
        console.error("Team key updaters unavailable", {
          teamId,
          error: error instanceof Error ? error.message : String(error),
        });
        return [];
      }),
    ]);
    const latestSaves = new Map(updaters.map((row) => [row.provider, row]));
    const hinted = await withProviderKeyHints(keys, (provider) =>
      deps.readKey(teamId, provider)
    );
    return hinted.map((key) => ({
      ...key,
      updated_by: saverOfLatestSave(
        key.updated_at,
        latestSaves.get(key.provider)
      ),
    }));
  };
}
