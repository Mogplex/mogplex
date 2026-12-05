import type { ReactNode } from "react";
import { MogplexMark } from "@/components/brand/mogplex-mark";
import { cn } from "@/lib/utils";
import { AuthHeader } from "./auth-header";
import "./auth-shell.css";

type AuthShellProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  /**
   * What sits above the title: the brandmark by default, a back link,
   * a team tile or the consent pair when a page passes one, nothing
   * when `null`.
   */
  lead?: ReactNode | null;
  /** A note between the heading and the body (plan chip, session state). */
  notice?: ReactNode;
  children?: ReactNode;
  /** The centered 13px line that closes the panel (terms, support). */
  legal?: ReactNode;
  legalTestId?: string;
  /** Lines under the panel; wrap each in `AuthFoot`. */
  foot?: ReactNode;
  /** Header state; see `AuthHeader`. */
  signedInEmail?: string | null;
  role?: "alert" | "status";
  titleId?: string;
  /** 20px panel gap for the sign-in form. */
  tight?: boolean;
  testId?: string;
};

/** One frame for every auth and notice route: header, 400px panel, foot. */
export function AuthShell({
  title,
  subtitle,
  lead,
  notice,
  children,
  legal,
  legalTestId,
  foot,
  signedInEmail,
  role,
  titleId = "auth-title",
  tight = false,
  testId,
}: AuthShellProps) {
  return (
    <div className="auth-shell">
      <AuthHeader signedInEmail={signedInEmail} />
      <main className="auth-main">
        <section
          className={cn("auth-panel", tight && "auth-panel--tight")}
          aria-labelledby={titleId}
          role={role}
          data-testid={testId}
        >
          <div className="auth-head">
            {lead === undefined ? <AuthMark /> : lead}
            <h1 className="auth-title" id={titleId}>
              {title}
            </h1>
            {subtitle ? <p className="auth-sub">{subtitle}</p> : null}
          </div>
          {notice}
          {children}
          {legal ? (
            <p className="auth-legal" data-testid={legalTestId}>
              {legal}
            </p>
          ) : null}
        </section>
        {foot}
      </main>
    </div>
  );
}

export function AuthMark() {
  return (
    <span className="auth-mark">
      <MogplexMark />
    </span>
  );
}

export function AuthFoot({ children }: { children: ReactNode }) {
  return <p className="auth-foot">{children}</p>;
}

/** A page-level fallback with the same ground while a client page loads. */
export function AuthShellFallback() {
  return <div className="auth-shell" />;
}
