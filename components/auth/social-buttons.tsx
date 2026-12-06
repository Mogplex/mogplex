"use client";

import { useState } from "react";
import { Icon } from "@/components/marketing/icons";
import { Button } from "@/components/ui/button";
import { trackActivation } from "@/lib/activation-tracking";
import { authClient } from "@/lib/better-auth/client";
import { AuthFormError } from "./auth-field";

export function GithubGlyph() {
  return (
    <svg viewBox="0 0 16 16" width={16} height={16} aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"
      />
    </svg>
  );
}

const PROVIDERS = [
  { id: "github", label: "GitHub", ProviderIcon: GithubGlyph },
  { id: "google", label: "Google", ProviderIcon: Icon.Google },
  { id: "microsoft", label: "Microsoft", ProviderIcon: Icon.Microsoft },
] as const;

type SocialProviderId = (typeof PROVIDERS)[number]["id"];

/**
 * The three provider buttons as 40px pills. `primary` makes one of them the
 * inverted primary (sign-up leads with GitHub); the others stay secondary.
 */
export function SocialButtons({
  next,
  source,
  primary,
}: {
  next: string;
  source: string;
  primary?: SocialProviderId;
}) {
  const [pendingProvider, setPendingProvider] =
    useState<SocialProviderId | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(provider: SocialProviderId) {
    setPendingProvider(provider);
    setError(null);
    if (source === "signup_page") {
      trackActivation("signup_submitted", { source, provider });
    }
    trackActivation("login_started", { source, provider });

    try {
      const { error: signInError } = await authClient.signIn.social({
        provider,
        callbackURL: next,
      });
      // On success better-auth navigates the page to the provider's
      // authorize URL, so only the error path continues here.
      if (signInError) {
        setPendingProvider(null);
        setError(
          signInError.message ?? `Couldn't start ${provider} sign-in.`
        );
      }
    } catch {
      setPendingProvider(null);
      setError("Network error — try again.");
    }
  }

  return (
    <div className="auth-stack">
      {PROVIDERS.map(({ id, label, ProviderIcon }) => (
        <Button
          key={id}
          type="button"
          size="lg"
          variant={primary === id ? "default" : "secondary"}
          className="w-full"
          onClick={() => start(id)}
          disabled={pendingProvider !== null}
          data-testid={`auth-social-${id}`}
        >
          <ProviderIcon size={16} />
          {pendingProvider === id ? "Redirecting…" : `Continue with ${label}`}
        </Button>
      ))}
      <AuthFormError message={error} testId="auth-social-error" />
    </div>
  );
}
