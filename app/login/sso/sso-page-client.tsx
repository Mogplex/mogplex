"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AuthFoot,
  AuthShell,
  AuthShellFallback,
} from "@/components/auth/auth-shell";
import { SsoForm } from "@/components/auth/sso-form";
import { resolveLoginNext } from "@/lib/login-next";

function SsoContent() {
  const params = useSearchParams();
  const next = resolveLoginNext(params.get("next"));

  return (
    <AuthShell
      title="Sign in with SSO"
      subtitle="Enter your work email and we'll route you to your organization's identity provider."
      signedInEmail={null}
      foot={
        <AuthFoot>
          Not using SSO? <Link href="/login">Sign in another way</Link>
        </AuthFoot>
      }
    >
      <SsoForm next={next} />
    </AuthShell>
  );
}

export function SsoPageClient() {
  return (
    <Suspense fallback={<AuthShellFallback />}>
      <SsoContent />
    </Suspense>
  );
}
