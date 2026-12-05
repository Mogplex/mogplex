import type { Metadata } from "next";
import { Check, Link as LinkIcon } from "iconoir-react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AuthNotice } from "@/components/auth/auth-notice";
import { AuthMark, AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/better-auth/server";
import { readOAuthConsent } from "@/lib/better-auth/oauth-consent";
import { scopeInitials } from "@/lib/scope-initials";
import { PRIVATE_NO_INDEX_ROBOTS } from "@/lib/seo";
import { submitOAuthConsent } from "./actions";

export const metadata: Metadata = {
  title: "Connect an app — Mogplex",
  robots: PRIVATE_NO_INDEX_ROBOTS,
};

export const dynamic = "force-dynamic";

const SCOPE_LABELS: Record<string, string> = {
  read: "Read your Mogplex resources",
  write: "Create and update your Mogplex resources",
  offline_access: "Stay connected when you are away",
  openid: "Verify your identity",
  profile: "View your name and profile",
  email: "View your email address",
};

export default async function OAuthConsentPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value])
      params.append(key, item);
  }
  const query = params.toString();
  const context = await auth.$context;
  const consent = await readOAuthConsent(query, context.secret);
  if (!consent) {
    return (
      <AuthNotice
        role="alert"
        title="This connection request has expired."
        text="Return to the app and start connecting to Mogplex again."
        action={
          <Button asChild size="lg">
            <Link href="/login">Sign in to Mogplex</Link>
          </Button>
        }
      />
    );
  }
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect(`/login?next=${encodeURIComponent(`/oauth/consent?${query}`)}`);
  const client = await context.adapter.findOne<{ name?: string; disabled?: boolean }>({
    model: "oauthClient",
    where: [{ field: "clientId", value: consent.clientId }],
  });
  if (!client || client.disabled) redirect("/oauth/consent");
  const clientName = client.name || "this app";
  return (
    <AuthShell
      title={<>Connect {clientName}?</>}
      subtitle={
        <>
          Signed in as <b>{session.user.email}</b>
        </>
      }
      signedInEmail={session.user.email}
      lead={
        <div className="auth-pair" aria-hidden="true">
          <AuthMark />
          <LinkIcon width={16} height={16} />
          <span className="auth-app">{scopeInitials(clientName)}</span>
        </div>
      }
    >
      <form action={submitOAuthConsent.bind(null, query)} className="auth-form">
        <p className="auth-text">This app is requesting permission to:</p>
        <ul className="auth-scopes">
          {consent.scopes.map((scope) => (
            <li key={scope}>
              <Check aria-hidden width={16} height={16} />
              {SCOPE_LABELS[scope] ?? scope}
            </li>
          ))}
        </ul>
        <p className="auth-help">You will return to {consent.destination}.</p>
        <div className="auth-actions">
          <Button type="submit" size="lg" name="decision" value="allow">
            Allow access
          </Button>
          <Button type="submit" size="lg" variant="ghost" name="decision" value="deny">
            Cancel
          </Button>
        </div>
      </form>
    </AuthShell>
  );
}
