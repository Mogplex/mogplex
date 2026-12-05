"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthDivider, AuthNote } from "@/components/auth/auth-field";
import {
  AuthFoot,
  AuthShell,
  AuthShellFallback,
} from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { SignedInPanel } from "@/components/auth/signed-in-panel";
import { SocialButtons } from "@/components/auth/social-buttons";
import { useSession } from "@/lib/better-auth/client";
import {
  resolveAuthorizeResumeNext,
  resolveLoginError,
  resolveLoginNext,
} from "@/lib/login-next";

function LoginNotice({
  expired,
  error,
  verified,
  reset,
}: {
  expired: boolean;
  error: string | null;
  verified: boolean;
  reset: boolean;
}) {
  if (!expired && !error && !verified && !reset) return null;

  return (
    <div className="auth-stack">
      {expired ? (
        <AuthNote>
          Your session expired. <b>Sign in again</b> to continue.
        </AuthNote>
      ) : null}
      {verified ? (
        <AuthNote tone="ok">
          <b>Email verified.</b> Sign in to continue.
        </AuthNote>
      ) : null}
      {reset ? (
        <AuthNote tone="ok">
          <b>Password updated.</b> Sign in with the new one.
        </AuthNote>
      ) : null}
      {error ? (
        <AuthNote tone="bad" role="alert">
          {error.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}
        </AuthNote>
      ) : null}
    </div>
  );
}

function LoginContent() {
  const params = useSearchParams();
  // OAuth authorize requests (mogplex CLI, hosted MCP clients) land here
  // with the raw authorize query instead of `next` — resume them after login.
  const next = params.get("next")
    ? resolveLoginNext(params.get("next"))
    : (resolveAuthorizeResumeNext(new URLSearchParams(params.toString())) ??
      resolveLoginNext(null));
  const error = resolveLoginError(params.get("error"));
  const expired = params.get("expired") === "true";
  const verified = params.get("verified") === "1";
  const reset = params.get("reset") === "1";
  const { data: session } = useSession();
  const email = session?.user?.email ?? null;

  return (
    <AuthShell
      tight
      title="Sign in to Mogplex"
      subtitle="Use your email and password, or continue with a provider."
      signedInEmail={email}
      notice={
        <LoginNotice
          expired={expired}
          error={error}
          verified={verified}
          reset={reset}
        />
      }
      legal={
        email ? undefined : (
          <>
            By continuing, you agree to the{" "}
            <Link href="/terms">Terms of Service</Link> and{" "}
            <Link href="/privacy">Privacy Policy</Link>.
          </>
        )
      }
      legalTestId="login-legal"
      foot={
        <AuthFoot>
          New to Mogplex? <Link href="/signup">Create an account</Link>
        </AuthFoot>
      }
    >
      {email ? (
        <SignedInPanel email={email} next={next} />
      ) : (
        <>
          <SignInForm next={next} />
          <AuthDivider />
          <div className="auth-stack">
            <SocialButtons next={next} source="login_page" />
            <Link
              href={`/login/sso?next=${encodeURIComponent(next)}`}
              className="auth-minor auth-minor--center"
            >
              Use single sign-on (SSO) →
            </Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}

export function LoginPageClient() {
  return (
    <Suspense fallback={<AuthShellFallback />}>
      <LoginContent />
    </Suspense>
  );
}
