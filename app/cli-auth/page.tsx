import type { Metadata } from "next";
import { AuthNotice } from "@/components/auth/auth-notice";
import { Button } from "@/components/ui/button";
import { PRIVATE_NO_INDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "CLI authorization — Mogplex",
  robots: PRIVATE_NO_INDEX_ROBOTS,
};

/**
 * /cli-auth — retired PAT-handoff flow.
 *
 * CLI login is OAuth (authorization-code + PKCE) as of August 2026: the CLI
 * drives /api/auth/mcp/authorize directly and never links here. This stub
 * only catches pre-OAuth CLI builds so they get an upgrade prompt instead
 * of a broken consent screen.
 */
export default function CliAuthPage() {
  return (
    <AuthNotice
      title="Update Mogplex to sign in"
      text="This version of the CLI signs in through a flow Mogplex no longer offers. Update it, then start sign-in again."
      signedInEmail={null}
      action={
        <Button asChild size="lg">
          <a href="https://docs.mogplex.com">Open the docs</a>
        </Button>
      }
    >
      <div className="auth-form">
        <p className="auth-text">Update Mogplex before sign-in. Run:</p>
        <pre className="auth-codeblock">
          <code>mogplex --update</code>
        </pre>
        <p className="auth-text">
          If this command fails, install the current version:
        </p>
        <pre className="auth-codeblock">
          <code>curl -fsSL https://install.mogplex.com/install.sh | sh</code>
        </pre>
        <p className="auth-text">
          Start <code className="auth-code">mogplex</code> again and complete
          sign-in in the browser.
        </p>
      </div>
    </AuthNotice>
  );
}
