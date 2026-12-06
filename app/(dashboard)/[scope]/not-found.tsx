"use client";

import Link from "next/link";
import { usePathname, useParams } from "next/navigation";
import { Search } from "iconoir-react";
import { EmptyState } from "@/components/kit/empty-state";
import { Button } from "@/components/ui/button";
import { NOT_FOUND_TEXT, NOT_FOUND_TITLE } from "@/components/not-found-copy";
import { scopedHref } from "@/lib/scoped-href";

/**
 * `notFound()` from a page inside the app shell (an unknown settings section,
 * a run that does not exist). The shell stays up, so this is a kit empty
 * state in the page column; the root notice template is for paths outside
 * the shell. Next passes no props here, so the scope comes from the params.
 */
export default function ScopeNotFound() {
  const { scope } = useParams<{ scope: string }>();
  const pathname = usePathname();

  return (
    <div className="flex min-h-full items-center justify-center px-6 py-12">
      <EmptyState
        className="w-full max-w-md"
        titleTag="h2"
        icon={<Search aria-hidden="true" />}
        title={NOT_FOUND_TITLE}
        text={NOT_FOUND_TEXT}
        reference={`missing path · ${pathname}`}
        actions={
          <>
            <Button asChild size="sm">
              <Link href={scopedHref(scope, "/control")}>Return to Mogplex</Link>
            </Button>
            <Button asChild size="sm" variant="secondary">
              <Link href="/login">Sign in</Link>
            </Button>
          </>
        }
      />
    </div>
  );
}
