import type { Metadata } from "next";
import { loadSignedInEmail } from "@/lib/auth/signed-in-email";
import { NO_INDEX_ROBOTS } from "@/lib/seo";
import { CheckoutPageClient } from "./checkout-page-client";

export const metadata: Metadata = {
  title: "Checkout | Mogplex",
  description: "Confirm your plan and continue to secure checkout.",
  robots: NO_INDEX_ROBOTS,
};

/**
 * Checkout always has a session, so the header's email comes from the
 * server and renders settled. When the lookup fails the header falls back
 * to the client session, as before.
 */
export default async function CheckoutPage() {
  const signedInEmail = await loadSignedInEmail().catch((error: unknown) => {
    console.error("Checkout signed-in email lookup failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  });
  return <CheckoutPageClient signedInEmail={signedInEmail ?? undefined} />;
}
