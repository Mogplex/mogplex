import { getProfileId } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * The signed-in person's email for the auth shell header, or null when no
 * one is signed in. Server pages pass it so the header renders settled
 * instead of flashing Log in / Sign up until the client session resolves.
 * A page that already resolved the profile passes its id to skip the
 * second session lookup.
 */
export async function loadSignedInEmail(
  knownProfileId?: string
): Promise<string | null> {
  const profileId = knownProfileId ?? (await getProfileId());
  if (!profileId) return null;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("email")
    .eq("id", profileId)
    .maybeSingle();
  return (profile?.email as string | null) ?? null;
}
