import type { Metadata } from "next";
import Link from "next/link";
import { AuthFoot, AuthShell } from "@/components/auth/auth-shell";
import { NewCodeForm } from "@/components/marketing/new-code-form";
import { NO_INDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Get a new code — Mogplex",
  description:
    "Already signed in to Mogplex on another device? Email yourself a new single-use access code.",
  robots: NO_INDEX_ROBOTS,
};

export default function NewCodePage() {
  return (
    <AuthShell
      title="Get a new access code"
      subtitle="Lost the code from a previous device? Enter the email tied to your account and we'll send a single-use replacement."
      signedInEmail={null}
      foot={
        <AuthFoot>
          Have a code? <Link href="/login">Back to sign in</Link>
        </AuthFoot>
      }
    >
      <NewCodeForm />
    </AuthShell>
  );
}
