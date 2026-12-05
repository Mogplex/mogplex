import type { ReactNode } from "react";
import { AuthFoot, AuthShell } from "./auth-shell";

/**
 * The notice template: a title, one paragraph, an optional `code · value`
 * line and one action in the auth panel, with the support line under it.
 * Used by every route that only has something to say (auth errors, expired
 * links, retired flows, confirmations). The panel is a polite `status` by
 * default; failures pass `role="alert"` so assistive technology announces
 * them at once.
 */
export function AuthNotice({
  role = "status",
  title,
  text,
  code,
  action,
  children,
  signedInEmail,
  foot = <SupportFoot />,
  titleId,
  testId,
}: {
  role?: "alert" | "status";
  title: ReactNode;
  text: ReactNode;
  code?: string;
  action?: ReactNode;
  children?: ReactNode;
  signedInEmail?: string | null;
  foot?: ReactNode;
  titleId?: string;
  testId?: string;
}) {
  return (
    <AuthShell
      role={role}
      title={title}
      subtitle={text}
      signedInEmail={signedInEmail}
      foot={foot}
      titleId={titleId}
      testId={testId}
    >
      {code ? <p className="auth-code">code · {code}</p> : null}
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
