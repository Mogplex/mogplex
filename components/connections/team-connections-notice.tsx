"use client";

import Link from "next/link";
import { Lock } from "iconoir-react";
import { EmptyState } from "@/components/kit/empty-state";
import { Page, PageHead } from "@/components/kit/page-head";
import { Panel } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { useMemberships } from "@/hooks/use-memberships";
import { scopedHref } from "@/lib/scoped-href";
import { CONNECTIONS_HEAD } from "./connections-tabs";

/** Shown in a team scope: connections live on the personal account. */
export function TeamConnectionsNotice() {
  const { memberships } = useMemberships();
  const personalSlug = memberships.personal.slug;
  return (
    <Page>
      <PageHead title={CONNECTIONS_HEAD.title} description={CONNECTIONS_HEAD.description} />
      <Panel flush className="mt-4">
        <EmptyState
          icon={<Lock aria-hidden="true" />}
          title="Personal connections"
          titleTag="h2"
          text="Connections belong to your personal account. Shared team connections are not available yet."
          actions={
            personalSlug ? (
              <Button asChild variant="secondary">
                <Link href={scopedHref(personalSlug, "/connections")}>Open personal connections</Link>
              </Button>
            ) : undefined
          }
        />
      </Panel>
    </Page>
  );
}
