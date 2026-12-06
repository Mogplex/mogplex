"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { Refresh, WarningTriangle } from "iconoir-react";
import { AuthNotice } from "@/components/auth/auth-notice";
import { EmptyState } from "@/components/kit/empty-state";
import { Button } from "@/components/ui/button";

export type RouteErrorProps = {
  error: Error & { digest?: string };
  retry: () => void;
};

function useReportedError(error: RouteErrorProps["error"]) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
}

/**
 * The error boundary inside the app shell: the shell stays up around it, so
 * it is a kit empty state in the page column, never a second frame. The
 * message hides the error itself; the digest is the reference for support.
 */
export function RouteError({ error, retry }: RouteErrorProps) {
  useReportedError(error);
  return (
    <div className="flex min-h-full items-center justify-center px-6 py-12">
      <EmptyState
        role="alert"
        className="w-full max-w-md"
        titleTag="h2"
        icon={<WarningTriangle aria-hidden="true" />}
        title="Something went wrong"
        reference={error.digest ? `Reference: ${error.digest}` : undefined}
        actions={
          <Button onClick={retry} variant="secondary" size="sm">
            <Refresh aria-hidden="true" />
            Try again
          </Button>
        }
      />
    </div>
  );
}

/**
 * The same boundary outside the app shell (the root and global boundaries),
 * on the notice template so a failure before the shell mounts still looks
 * like Mogplex and offers a way back.
 */
export function RootRouteError({ error, retry }: RouteErrorProps) {
  useReportedError(error);
  return (
    <AuthNotice
      role="alert"
      title="Something went wrong"
      text="The page could not be rendered. Try again, or return to Mogplex and open it from there."
      meta={error.digest ? `reference · ${error.digest}` : undefined}
      action={
        <>
          <Button size="lg" onClick={retry}>
            Try again
          </Button>
          <Button asChild size="lg" variant="ghost">
            <Link href="/">Return to Mogplex</Link>
          </Button>
        </>
      }
    />
  );
}
