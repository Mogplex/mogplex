"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthFormError, AuthNote } from "@/components/auth/auth-field";
import { AuthNotice } from "@/components/auth/auth-notice";
import {
  AuthFoot,
  AuthShell,
  AuthShellFallback,
} from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import {
  parsePlanIntent,
  planIntentSummary,
} from "@/lib/billing/plan-intent";

type BillingInterval = "month" | "year";

// The confirm step between signup and Stripe: one screen that names the plan
// and the price, then hands off to Stripe Checkout. The proxy guarantees a
// session here — unauthenticated visits bounce to /login with this URL as
// `next`, so the plan survives the round-trip.
function CheckoutContent({ signedInEmail }: { signedInEmail?: string }) {
  const params = useSearchParams();
  const plan = parsePlanIntent(params.get("plan"));
  const subscribed = params.get("billing") === "plan-submitted";
  const cancelled = params.get("billing") === "cancelled";
  const [interval, setInterval] = useState<BillingInterval>("month");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  if (!plan) {
    return (
      <AuthNotice
        signedInEmail={signedInEmail}
        title="Pick an Individual plan first."
        text="This page needs a plan before checkout. Pricing lists each available Individual plan."
        foot={null}
        action={
          <Button asChild size="lg">
            <Link href="/pricing">See pricing</Link>
          </Button>
        }
      />
    );
  }

  const summary = planIntentSummary(plan);

  if (subscribed) {
    return (
      <AuthNotice
        signedInEmail={signedInEmail}
        title={`You are on ${summary.name}.`}
        text="Payment is confirmed. Your capacity will update after Stripe confirms the billing event."
        foot={null}
        testId="checkout-success"
        action={
          <Button asChild size="lg">
            <Link href="/">Open your workspace</Link>
          </Button>
        }
      />
    );
  }

  async function startCheckout() {
    setError(null);
    setIsPending(true);
    try {
      const response = await fetch("/api/billing/capacity/plan/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planCode: plan,
          interval,
          returnPath: `/checkout?plan=${plan}`,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        url?: string;
        error?: string;
      } | null;
      if (response.status === 503) {
        setError(
          "Purchases are not configured on this deployment. Your current account remains available."
        );
        setIsPending(false);
        return;
      }
      if (response.status === 409) {
        setError(
          "This account already has a subscription. Manage it from Billing in Settings."
        );
        setIsPending(false);
        return;
      }
      if (!response.ok || !payload?.url) {
        setError(payload?.error ?? "Checkout failed. Try again.");
        setIsPending(false);
        return;
      }
      window.location.assign(payload.url);
    } catch {
      setError("Network error. Try again.");
      setIsPending(false);
    }
  }

  return (
    <AuthShell
      signedInEmail={signedInEmail}
      title={`Confirm ${summary.name}.`}
      subtitle={
        <>
          {summary.concurrency} parallel agent runs, {summary.retainedDataGb} GB
          Storage, and {summary.hostedUsage}
          /month Inference. Each $1 of inference credit pays for $1 of model
          usage. Cancel from Billing in Settings.{" "}
          <Link href="/pricing">Compare plans.</Link>
        </>
      }
      notice={
        cancelled ? (
          <AuthNote>Checkout was cancelled. Nothing was charged.</AuthNote>
        ) : null
      }
      testId="checkout-confirm"
      legal="Payments run on Stripe. Mogplex never sees your card."
      foot={
        <AuthFoot>
          Need a different capacity level?{" "}
          <Link href="/pricing">Compare Individual plans</Link>
        </AuthFoot>
      }
    >
      <div className="auth-form">
        <fieldset className="auth-block">
          <legend className="sr-only">Billing interval</legend>
          <label className="auth-choice">
            <input
              type="radio"
              name="interval"
              checked={interval === "month"}
              onChange={() => setInterval("month")}
              disabled={isPending}
            />
            <span className="auth-choice-text">
              <span className="auth-choice-title">Monthly</span>
              <span className="auth-choice-sub">{summary.monthlyPrice}/month</span>
            </span>
          </label>
          <label className="auth-choice">
            <input
              type="radio"
              name="interval"
              checked={interval === "year"}
              onChange={() => setInterval("year")}
              disabled={isPending}
            />
            <span className="auth-choice-text">
              <span className="auth-choice-title">Annual, save 15%</span>
              <span className="auth-choice-sub">{summary.annualPrice}/year</span>
            </span>
          </label>
        </fieldset>
        <AuthFormError message={error} testId="checkout-error" />
        <Button
          type="button"
          size="lg"
          className="w-full"
          onClick={startCheckout}
          disabled={isPending}
          data-testid="checkout-continue"
        >
          {isPending ? "Opening secure checkout…" : "Continue to secure checkout"}
        </Button>
      </div>
    </AuthShell>
  );
}
export function CheckoutPageClient({
  signedInEmail,
}: {
  /** From the server; undefined lets the header read the client session. */
  signedInEmail?: string;
}) {
  return (
    <Suspense fallback={<AuthShellFallback />}>
      <CheckoutContent signedInEmail={signedInEmail} />
    </Suspense>
  );
}
