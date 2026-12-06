"use client";

import { useState } from "react";
import { Icon } from "@/components/marketing/icons";
import { Button } from "@/components/ui/button";
import { trackActivation } from "@/lib/activation-tracking";
import { authClient } from "@/lib/better-auth/client";
import { GithubGlyph } from "@/components/brand/github-glyph";
import { AuthFormError } from "./auth-field";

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
