"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AuthFoot,
  AuthShell,
  AuthShellFallback,
} from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

function ResetPasswordContent() {
  const params = useSearchParams();
  // better-auth's emailed link redirects here with ?token=…; an expired or
  // already-used link arrives as ?error=INVALID_TOKEN with no token.
  const rawToken = params.get("token");
  const token = rawToken && params.get("error") === null ? rawToken : null;

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Your new password signs you in on every device."
      signedInEmail={null}
      foot={
        <AuthFoot>
          Back to <Link href="/login">sign in</Link>
        </AuthFoot>
      }
    >
      <ResetPasswordForm token={token} />
    </AuthShell>
  );
}

export function ResetPasswordPageClient() {
  return (
    <Suspense fallback={<AuthShellFallback />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
