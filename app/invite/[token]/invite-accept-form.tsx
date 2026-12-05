"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AcceptInviteResponse } from "@/app/api/invites/[token]/route";
import { AuthFormError, AuthNote } from "@/components/auth/auth-field";
import { Button } from "@/components/ui/button";

type Props = {
  token: string;
  emailMatch: boolean;
  inviteEmail: string;
  currentEmail: string;
};

export function InviteAcceptForm({
  token,
  emailMatch,
  inviteEmail,
  currentEmail,
}: Props) {
  const router = useRouter();
  const [confirmMismatch, setConfirmMismatch] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAccept = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/invites/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmMismatch }),
      });
      const data = (await res.json().catch(() => ({}))) as
        | AcceptInviteResponse
        | { error?: string };
      if (!res.ok || !("team" in data)) {
        const code = "error" in data ? data.error : undefined;
        setError(
          code === "expired"
            ? "This invitation has expired."
            : code === "already_accepted"
              ? "This invitation has already been accepted."
              : code === "mismatch_unconfirmed"
                ? "Please confirm you want to join with a different email."
                : code || "Failed to accept invitation"
        );
        setSubmitting(false);
        return;
      }
      router.push(`/${data.team.slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to accept");
      setSubmitting(false);
    }
  };

  const canAccept = emailMatch || confirmMismatch;

  return (
    <div className="auth-form">
      {!emailMatch && (
        <AuthNote tone="bad" role="status">
          This invitation was sent to <b>{inviteEmail}</b>, but you&apos;re
          signed in as <b>{currentEmail}</b>.
          <label className="auth-choice mt-2">
            <input
              type="checkbox"
              checked={confirmMismatch}
              onChange={(e) => setConfirmMismatch(e.target.checked)}
            />
            <span className="auth-choice-text">
              <span className="auth-choice-sub">
                I want to join with my current account ({currentEmail})
                instead.
              </span>
            </span>
          </label>
        </AuthNote>
      )}

      <AuthFormError message={error} testId="invite-accept-error" />

      <div className="auth-stack">
        <Button
          type="button"
          size="lg"
          className="w-full"
          onClick={handleAccept}
          disabled={submitting || !canAccept}
        >
          {submitting ? "Joining…" : "Accept invitation"}
        </Button>
        <Link href="/" className="auth-minor auth-minor--center">
          ← Home
        </Link>
      </div>
    </div>
  );
}
