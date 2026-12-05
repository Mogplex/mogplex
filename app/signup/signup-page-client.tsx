"use client";

import { Suspense } from "react";
import { CheckCircle } from "iconoir-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthNote } from "@/components/auth/auth-field";
import {
  AuthFoot,
  AuthShell,
  AuthShellFallback,
} from "@/components/auth/auth-shell";
import { SignedInPanel } from "@/components/auth/signed-in-panel";
import { SocialButtons } from "@/components/auth/social-buttons";
import { useSession } from "@/lib/better-auth/client";
import {
  checkoutPath,
  parsePlanIntent,
  planIntentSummary,
} from "@/lib/billing/plan-intent";
import { resolveLoginNext } from "@/lib/login-next";

function SignupContent() {
  const params = useSearchParams();
  // A tier card on /pricing passes the plan the visitor clicked. Carry it
  // through signup so they land on checkout for that plan — not on the
  // dashboard with their purchase intent dropped on the floor.
  const plan = parsePlanIntent(params.get("plan"));
  const planNext = plan ? checkoutPath(plan) : null;
  const next = planNext ?? resolveLoginNext(params.get("next"));
  const summary = plan ? planIntentSummary(plan) : null;
  const { data: session } = useSession();
  const email = session?.user?.email ?? null;

  return (
    <AuthShell
      title="Start now."
      subtitle="Create your account with GitHub, Google, or Microsoft, then confirm the Individual plan you chose."
      signedInEmail={email}
      notice={
        summary ? (
          <AuthNote
            icon={<CheckCircle aria-hidden width={16} height={16} />}
            testId="plan-chip"
          >
            <b>{summary.name}</b>: {summary.monthlyPrice}/month,{" "}
            {summary.concurrency} parallel agent runs, {summary.retainedDataGb}{" "}
            GB Storage. Checkout comes after this step.{" "}
            <Link href="/pricing">Change plan</Link>
          </AuthNote>
        ) : null
      }
      legal={
        email ? undefined : (
          <>
            By creating an account, you agree to the{" "}
            <Link href="/terms">Terms of Service</Link> and{" "}
            <Link href="/privacy">Privacy Policy</Link>.
          </>
        )
      }
      legalTestId="signup-legal"
      foot={
        <>
          <AuthFoot>
            Already have an account?{" "}
            <Link
              href={
                planNext ? `/login?next=${encodeURIComponent(planNext)}` : "/login"
              }
            >
              Sign in
            </Link>
          </AuthFoot>
          <AuthFoot>
            Prefer to read the code first?{" "}
            <a href="https://github.com/mogplex/mogplex">
              github.com/mogplex/mogplex →
            </a>
          </AuthFoot>
        </>
      }
    >
      {email ? (
        <SignedInPanel email={email} next={next} />
      ) : (
        <>
          <SocialButtons next={next} source="signup_page" primary="github" />
          <p className="auth-text auth-rule">
            Your plan sets parallel agent runs, Storage, and Inference. Each $1
            of inference credit pays for $1 of model usage.{" "}
            <Link href="/pricing">See the full rate card.</Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}

export function SignupPageClient() {
  return (
    <Suspense fallback={<AuthShellFallback />}>
      <SignupContent />
    </Suspense>
  );
}
