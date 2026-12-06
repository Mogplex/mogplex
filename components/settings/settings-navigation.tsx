"use client";

import Link from "next/link";
import { ArrowLeft } from "iconoir-react";
import { useParams, usePathname } from "next/navigation";
import { useMemberships } from "@/hooks/use-memberships";
import { useSelfHostedMode } from "@/components/self-hosted-provider";
import { buildSettingsNavItems } from "@/lib/settings-navigation";

export function SettingsNavigation({ onBack, onNavigate }: {
  onBack: () => void;
  onNavigate?: () => void;
}) {
  const { scope } = useParams<{ scope: string }>();
  const pathname = usePathname();
  const { memberships, isLoading } = useMemberships();
  const selfHosted = useSelfHostedMode();
  const team = memberships.teams.find((item) => item.slug === scope);
  const personal = memberships.personal.slug === scope;
  const items = team || personal
    ? buildSettingsNavItems(scope, team ? "team" : "personal", team?.role === "owner" || team?.role === "admin", { hideBilling: selfHosted })
    : [];

  return (
    <nav aria-label="Settings" className="app-sidebar-group" data-grow="true">
      <button type="button" onClick={onBack} aria-label="Back to main navigation from Settings"
        className="app-sidebar-link app-sidebar-back focus-visible:outline-ring w-full text-left outline-none focus-visible:outline-1">
        <ArrowLeft aria-hidden="true" className="size-4" />
        <span className="app-sidebar-link-label">Settings</span>
      </button>
      <div className="app-sidebar-label">{team ? team.name : "Personal"}</div>
      {isLoading && <p className="text-muted-foreground px-2 text-xs" role="status">Loading settings…</p>}
      {!isLoading && items.length === 0 && <p className="text-muted-foreground px-2 text-xs" role="status">Settings navigation is unavailable.</p>}
      {items.map((item) => (
        <Link key={item.id} href={item.href} onClick={onNavigate}
          data-testid={`settings-nav-${item.id}`}
          aria-current={pathname === item.href ? "page" : undefined}
          className="app-sidebar-link focus-visible:outline-ring pl-2.5 outline-none focus-visible:outline-1">
          <span className="app-sidebar-link-label truncate">{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}
