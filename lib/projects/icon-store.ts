import type { SupabaseClient } from "@supabase/supabase-js";
import type { ResolvedIcon } from "@/lib/projects/icon-auto-resolve";
import {
  applyResourceOwnerScope,
  type ProductResourceScope,
} from "@/lib/team-resource-scope";

type IconRow = { icon_url: string | null; icon_cleared: boolean | null };

/**
 * Stores an auto-resolved favicon, but only on a repo that still has no icon
 * and was never cleared: an icon the operator chose or removed while the
 * lookup ran always wins. Returns what the repo holds afterwards, or null
 * when the repo is outside the caller's scope.
 */
export async function storeResolvedIcon(
  client: SupabaseClient,
  repoId: string,
  scope: ProductResourceScope,
  iconUrl: string
): Promise<ResolvedIcon | null> {
  const update = applyResourceOwnerScope(
    client
      .from("repos")
      .update({ icon_url: iconUrl })
      .eq("id", repoId)
      .is("icon_url", null)
      .eq("icon_cleared", false),
    scope
  );
  const { error } = await update;
  if (error) throw new Error(`Failed to store repo icon: ${error.message}`);

  // A plain string (not a literal type) keeps supabase-js from parsing the
  // select into a type too deep to instantiate under the scope helper.
  const columns = ["icon_url", "icon_cleared"].join(", ");
  const read = applyResourceOwnerScope(
    client.from("repos").select(columns).eq("id", repoId),
    scope
  );
  const { data, error: readError } = await read.maybeSingle<IconRow>();
  if (readError)
    throw new Error(`Failed to read repo icon: ${readError.message}`);
  if (!data) return null;
  return { icon_url: data.icon_url, icon_cleared: data.icon_cleared === true };
}
