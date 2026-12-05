"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { AuthFormError } from "@/components/auth/auth-field";
import { AuthNotice } from "@/components/auth/auth-notice";
import { Button } from "@/components/ui/button";

import { unsubscribeAction } from "./actions";

// Note on the hidden `t` token field:
// The HMAC signature lives in the DOM, so anyone with the page source can
// extract it and re-POST the same address forever. We accept this because:
//   1. The action only writes to `email_unsubscribes`, which is an
//      idempotent upsert — repeat POSTs are no-ops.
//   2. The token is bound to a single email (the one in the same hidden
//      field), so it can only opt out that one address.
//   3. There is no re-subscribe flow that would let a replay re-enable
//      a previous opt-out.
// If we ever add a re-subscribe path, the action must also enforce a
// rate-limit or an `unsubscribed_at` freshness check before honoring it.

type State =
  | { kind: "idle" }
  | { kind: "done"; email: string }
  | { kind: "error"; message: string };

export function UnsubscribeConfirmForm({
  email,
  token,
}: {
  email: string;
  token: string;
}) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [pending, startTransition] = useTransition();

  if (state.kind === "done") {
    return (
      <AuthNotice
        title={
          <>
            <b>{state.email}</b> has been unsubscribed.
          </>
        }
        text="You won't receive further email from Mogplex, including new access codes. If you change your mind, reply to a past message and we'll re-add you."
        signedInEmail={null}
        action={
          <Button asChild size="lg">
            <Link href="/">Return to Mogplex</Link>
          </Button>
        }
      />
    );
  }

  return (
    <AuthNotice
      role={null}
      title={
        <>
          Unsubscribe <b>{email}</b> from all Mogplex email?
        </>
      }
      text="This stops every message from Mogplex, including new sign-in and access codes. You won't be able to use email-based sign-in for this address until we re-add you."
      signedInEmail={null}
    >
      <form
        className="auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          startTransition(async () => {
            const result = await unsubscribeAction(formData);
            if (result.ok) {
              setState({ kind: "done", email: result.email });
              return;
            }
            setState({
              kind: "error",
              message:
                result.reason === "invalid_token"
                  ? "This link is no longer valid."
                  : "Something went wrong. Please try again in a moment.",
            });
          });
        }}
      >
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="t" value={token} />
        <AuthFormError
          message={state.kind === "error" ? state.message : null}
          testId="unsubscribe-error"
        />
        <div className="auth-actions">
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Unsubscribing…" : "Confirm unsubscribe"}
          </Button>
        </div>
      </form>
    </AuthNotice>
  );
}
