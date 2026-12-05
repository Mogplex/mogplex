"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AuthNotice } from "@/components/auth/auth-notice";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const pathname = usePathname() || "/";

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
