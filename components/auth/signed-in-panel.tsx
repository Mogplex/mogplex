"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/better-auth/client";
import { AuthNote } from "./auth-field";

export function SignedInPanel({
  email,
  next,
}: {
  email: string;
  next: string;
}) {
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function signOut() {
    setIsSigningOut(true);
    try {
      await authClient.signOut();
    } catch {
      // Fall through to the reload — the server session state wins.
    }
    window.location.reload();
  }

  return (
    <div className="auth-form" data-testid="signed-in-panel">
      <AuthNote>
        Signed in as <b>{email}</b>
      </AuthNote>
      <div className="auth-actions">
        <Button asChild size="lg">
          <a href={next}>Continue</a>
        </Button>
        <Button
          type="button"
          size="lg"
          variant="secondary"
          onClick={signOut}
          disabled={isSigningOut}
          data-testid="signout-button"
        >
          {isSigningOut ? "Signing out…" : "Sign out"}
        </Button>
      </div>
    </div>
  );
}
