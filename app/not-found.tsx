"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AuthNotice } from "@/components/auth/auth-notice";
import { MarketingNotFound } from "@/components/marketing/marketing-not-found";
import { Button } from "@/components/ui/button";
import { isMarketingPath } from "@/lib/marketing-routes";

export default function NotFound() {
  const pathname = usePathname() || "/";

  // Anonymous visitors only reach unknown paths under the public subtrees;
  // under the marketing ones they stay on the marketing site.
  if (isMarketingPath(pathname)) {
    return <MarketingNotFound pathname={pathname} />;
  }

  return (
    <AuthNotice
      role="alert"
      title="Page not found"
      text="No page exists at this path. Return to Mogplex, or sign in again if your workspace session ended."
      meta={<span className="break-all">path · {pathname}</span>}
      action={
        <>
          <Button asChild size="lg">
            <Link href="/">Return to Mogplex</Link>
          </Button>
          <Button asChild size="lg" variant="ghost">
            <Link href="/login">Sign in</Link>
          </Button>
        </>
      }
    />
  );
}
