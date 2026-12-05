"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { OpenNewWindow } from "iconoir-react";
import { SettingsCard, SettingsSection } from "@/components/kit/settings";
import { Button } from "@/components/ui/button";

const noun = (count: number) => (count === 1 ? "repository" : "repositories");

/**
 * One GitHub owner's repositories, headed the way GitHub shows an account or
 * organization: avatar, login linking to its GitHub page, and a count. The
 * header also names the automations that can run on these repositories and
 * links to the GitHub App's access settings for this owner.
 */
export function RepositoryOwnerGroup({
  owner,
  count,
  manageUrl,
  automations,
  automationsHref,
  children,
}: {
  owner: string;
  count: number;
  manageUrl?: string | null;
  automations: Array<{ id: string; name: string }>;
  automationsHref: string;
  children: ReactNode;
}) {
  return (
    <SettingsSection
      aria-label={owner}
      title={
        <span className="inline-flex items-center gap-2">
          <img
            src={`https://github.com/${encodeURIComponent(owner)}.png?size=40`}
            alt=""
            width={20}
            height={20}
            loading="lazy"
            decoding="async"
            className="size-5 shrink-0 rounded-[4px] bg-[var(--wash)]"
          />
          <a
            href={`https://github.com/${encodeURIComponent(owner)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            {owner}
          </a>
        </span>
      }
      aside={
        <>
          <span className="app-meta">
            {count} {noun(count)}
          </span>
          {automations.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1">
              <span className="app-meta">· Runs</span>
              {automations.map((automation) => (
                <Link key={automation.id} href={automationsHref} className="app-chip">
                  {automation.name}
                </Link>
              ))}
            </span>
          ) : null}
        </>
      }
      actions={
        manageUrl ? (
          <Button asChild variant="ghost" size="sm">
            <a
              href={manageUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Manage ${owner} repository access on GitHub`}
            >
              Manage access on GitHub
              <OpenNewWindow aria-hidden="true" />
            </a>
          </Button>
        ) : undefined
      }
    >
      <SettingsCard as="ul" aria-label={`${owner} repositories`}>
        {children}
      </SettingsCard>
    </SettingsSection>
  );
}
