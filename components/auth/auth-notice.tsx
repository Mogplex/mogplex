import type { ReactNode } from "react";
import { AuthFoot, AuthShell } from "./auth-shell";

/**
 * The notice template: a title, one paragraph, an optional `code · value`
 * line and one action in the auth panel, with the support line under it.
 * Used by every route that only has something to say (auth errors, expired
 * links, retired flows, confirmations). The panel is a polite `status` by
 * default; failures pass `role="alert"` so assistive technology announces
 * them at once, and a notice that wraps a form passes `null` so its own
 * field errors do the announcing instead of the whole panel re-reading.
 */
export function AuthNotice({
  role = "status",
  title,
  text,
  code,
  meta,
  action,
  children,
  signedInEmail,
  foot = <SupportFoot />,
  titleId,
  testId,
}: {
  /** `null` leaves the panel without a live region, for a notice that wraps a form. */
  role?: "alert" | "status" | null;
  title: ReactNode;
  text: ReactNode;
  /** Shown as `code · value` in mono under the paragraph. */
  code?: string;
  /** A full mono line when the label is not "code" (a path, a reference). */
  meta?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  signedInEmail?: string | null;
  foot?: ReactNode;
  titleId?: string;
  testId?: string;
}) {
  return (
    <AuthShell
      role={role ?? undefined}
      title={title}
      subtitle={text}
      signedInEmail={signedInEmail}
      foot={foot}
      titleId={titleId}
      testId={testId}
    >
      {code ? <p className="auth-code">code · {code}</p> : null}
      {meta ? <p className="auth-code">{meta}</p> : null}
      {children}
      {action ? <div className="auth-actions">{action}</div> : null}
    </AuthShell>
  );
}

export function SupportFoot() {
  return (
    <AuthFoot>
      Still stuck? <a href="mailto:support@mogplex.com">support@mogplex.com</a>
    </AuthFoot>
  );
}
