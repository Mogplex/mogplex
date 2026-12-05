"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AuthNotice } from "@/components/auth/auth-notice";
import { AuthShellFallback } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";

const ERROR_MESSAGES: Record<string, string> = {
  expired: "Your session has expired. Please sign in again.",
  invalid_state:
    "OAuth state mismatch. This can happen if the login page was open in multiple tabs.",
  access_denied:
    "Access was denied. Make sure you authorize the required permissions.",
  server_error:
    "The authentication server returned an error. Try again in a moment.",
};

function ErrorContent() {
  const params = useSearchParams();
  const requested = params.get("code") || params.get("error");
  // Only known codes are echoed; anything else reads as "unknown" so the
  // query string cannot put arbitrary text on a trusted page.
  const code =
    requested && Object.hasOwn(ERROR_MESSAGES, requested)
      ? requested
      : "unknown";
  const message =
    ERROR_MESSAGES[code] ?? "Something went wrong during authentication.";

  return (
    <AuthNotice
      role="alert"
      title="Authentication error"
      text={message}
      code={code}
      signedInEmail={null}
      action={
        <Button asChild size="lg">
          <Link href="/login">Sign in again</Link>
        </Button>
      }
    />
  );
}

export function AuthErrorClient() {
  return (
    <Suspense fallback={<AuthShellFallback />}>
      <ErrorContent />
    </Suspense>
  );
}
