"use client";

import { Children, useState, type ReactNode } from "react";
import Link from "next/link";
import { OpenNewWindow } from "iconoir-react";
import { SettingsCard, SettingsSection } from "@/components/kit/settings";
import { Button } from "@/components/ui/button";

const noun = (count: number) => (count === 1 ? "repository" : "repositories");

/** Rows an owner card shows before "Show N more". */
export const OWNER_PREVIEW_ROWS = 5;

/**
 * One GitHub owner's repositories: a 20px initial tile, the login linking to
 * its GitHub page, a count, the automations that run on these repositories
 * (desktop), and the GitHub App's access settings for this owner (icon only
 * on a phone). The card shows five rows and folds the rest behind
 * "Show N more" unless `expanded` (a search is active).
 */
export function RepositoryOwnerGroup({
  owner,
  count,
  manageUrl,
  automations,
  automationsHref,
  expanded = false,
  children,
}: {
  owner: string;
  count: number;
  manageUrl?: string | null;
  automations: Array<{ id: string; name: string }>;
  automationsHref: string;
  expanded?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rows = Children.toArray(children);
  // Folding a single row away would cost as much room as showing it.
  const foldable = !expanded && rows.length > OWNER_PREVIEW_ROWS + 1;
  const hidden = rows.length - OWNER_PREVIEW_ROWS;
  const visible = foldable && !open ? rows.slice(0, OWNER_PREVIEW_ROWS) : rows;
  return (
    <SettingsSection
      aria-label={owner}
      className="set-repos-group"
      title={
        <span className="set-repos-owner">
          {/* The initial is drawn by CSS so the heading's text stays the login. */}
          <span
            aria-hidden="true"
            className="app-set-av app-set-av--sm set-repos-tile"
            data-initial={owner.charAt(0).toUpperCase()}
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
            <span className="set-repos-runs">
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
          <Button asChild variant="ghost" size="sm" className="max-lg:w-7 max-lg:px-0">
            <a
              href={manageUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Manage ${owner} repository access on GitHub`}
            >
              <span className="max-lg:sr-only">Manage access on GitHub</span>
              <OpenNewWindow aria-hidden="true" />
            </a>
          </Button>
        ) : undefined
      }
    >
      <SettingsCard as="ul" aria-label={`${owner} repositories`}>
        {visible}
        {foldable ? (
          <li>
            <button
              type="button"
              className="app-set-row set-repos-more"
              aria-expanded={open}
              onClick={() => setOpen((current) => !current)}
            >
              {open ? "Show fewer" : `Show ${hidden} more`}
            </button>
          </li>
        ) : null}
      </SettingsCard>
    </SettingsSection>
  );
}
