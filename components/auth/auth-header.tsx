"use client";

import Link from "next/link";
import { MogplexMark } from "@/components/brand/mogplex-mark";
import { MogplexWordmark } from "@/components/brand/mogplex-wordmark";
import { GITHUB_URL } from "@/components/marketing/mpx-chrome-constants";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/better-auth/client";
import { scopeInitials } from "@/lib/scope-initials";

const LINKS = [
  { label: "Platform", href: "/#capabilities" },
  { label: "Developers", href: "/#run" },
  { label: "Pricing", href: "/pricing" },
  { label: "Docs", href: "https://docs.mogplex.com" },
  { label: "GitHub", href: GITHUB_URL },
] as const;

/**
 * The 64px header above every auth and notice panel: brand, the public
 * links, and either Log in / Sign up or the signed-in person's email and
 * initials. `signedInEmail` is read from the session when a page does not
 * know it; `null` keeps a public page from asking.
 */
export function AuthHeader({
  signedInEmail,
}: {
  signedInEmail?: string | null;
}) {
  return (
    <header className="auth-nav">
      <div className="auth-col">
        <Link href="/" className="auth-logo" aria-label="Mogplex home">
          <MogplexMark style={{ height: 22 }} />
          <MogplexWordmark height={18} />
        </Link>
        <nav className="auth-links" aria-label="Main">
          {LINKS.map((link) =>
            link.href.startsWith("http") ? (
              <a key={link.label} href={link.href}>
                {link.label}
              </a>
            ) : (
              <Link key={link.label} href={link.href}>
                {link.label}
              </Link>
            )
          )}
        </nav>
        {signedInEmail === undefined ? (
          <SessionWho />
        ) : (
          <Who email={signedInEmail} />
        )}
      </div>
    </header>
  );
}

function SessionWho() {
  const { data: session } = useSession();
  return <Who email={session?.user?.email ?? null} />;
}

function Who({ email }: { email: string | null }) {
  if (!email) {
    return (
      <div className="auth-right">
        <Button asChild variant="ghost">
          <Link href="/login">Log in</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/signup">Sign up</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="auth-right">
      <span className="auth-who">{email}</span>
      <span className="auth-avatar" aria-label={`Signed in as ${email}`}>
        {scopeInitials(email.split("@")[0].replace(/[._-]+/g, " "))}
      </span>
    </div>
  );
}
