"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import useSWR from "swr";
import {
  getActiveTeamRequestHeaders,
  useActiveTeamId,
} from "@/components/active-scope-provider";
import { useMemberships } from "@/hooks/use-memberships";
import { SidebarCollapse } from "iconoir-react";
import { NavIcon } from "@/components/nav-icons";
import { PaletteIcon } from "@/components/palette-icons";
import { DOCS_URL } from "@/components/docs-url";
import {
  buildAppNavItems,
  isAppNavItemActive,
  type AppNavItem,
} from "@/lib/app-navigation";
import { formatUsd } from "@/lib/billing/catalog";
import type { CapacityBillingSummaryV2 } from "@/lib/billing/capacity-summary-types";
import { scopedHref } from "@/lib/scoped-href";
import { SettingsNavigation } from "@/components/settings/settings-navigation";
import { useSettingsNavigation } from "@/hooks/use-settings-navigation";
import { useSelfHostedMode } from "@/components/self-hosted-provider";
import { useAppSidebarToggle } from "@/hooks/use-app-shortcuts";
import { isAutomationEditorPath } from "@/lib/automations-route";

const SIDEBAR_COLLAPSED_KEY = "mogplex.appSidebar.collapsed";

function formatHostedUsageSummary(
  summary: CapacityBillingSummaryV2 | undefined
): string {
  if (!summary) return "Billing unavailable";
  const balanceCents =
    summary.hostedUsage.includedRemainingCents +
    summary.hostedUsage.purchasedRemainingCents;
  return `${formatUsd(balanceCents)} inference`;
}

function SidebarNavLink({
  item,
  compact,
  pathname,
  onClick,
  linkRef,
}: {
  item: AppNavItem;
  compact: boolean;
  pathname: string;
  onClick?: () => void;
  linkRef?: React.Ref<HTMLAnchorElement>;
}) {
  const active = isAppNavItemActive(pathname, item.match);
  return (
    <Link
      href={item.href}
      ref={linkRef}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-label={compact ? item.label : undefined}
      title={item.label}
      data-testid={`app-nav-${item.id}`}
      className="app-sidebar-link focus-visible:outline-ring outline-none focus-visible:outline-1"
    >
      <NavIcon id={item.id} />
      {compact ? null : (
        <span className="app-sidebar-link-label truncate">{item.label}</span>
      )}
    </Link>
  );
}

/** Primary destinations, then Settings after a hairline. */
function PrimaryNav({
  primaryItems,
  adminItems,
  compact,
  pathname,
  onNavigate,
  openSettings,
  settingsLinkRef,
}: {
  primaryItems: AppNavItem[];
  adminItems: AppNavItem[];
  compact: boolean;
  pathname: string;
  onNavigate?: () => void;
  openSettings: () => void;
  settingsLinkRef: React.Ref<HTMLAnchorElement>;
}) {
  return (
    <>
      <nav className="app-sidebar-group" data-grow="true" aria-label="Primary">
        {primaryItems.map((item) => (
          <SidebarNavLink
            key={item.id}
            item={item}
            compact={compact}
            pathname={pathname}
            onClick={onNavigate}
          />
        ))}
      </nav>
      {adminItems.length > 0 ? (
        <>
          <div className="app-sidebar-sep" aria-hidden="true" />
          <nav className="app-sidebar-group" aria-label="Admin">
            {adminItems.map((item) => (
              <SidebarNavLink
                key={item.id}
                item={item}
                compact={compact}
                pathname={pathname}
                onClick={item.id === "settings" ? openSettings : onNavigate}
                linkRef={item.id === "settings" ? settingsLinkRef : undefined}
              />
            ))}
          </nav>
          {/* Phone nav sheet only: the avatar menu (and its Docs link) is
              hidden below 1024, so Docs lives here; desktop keeps it there. */}
          <nav className="app-sidebar-group app-sidebar-docs" aria-label="Help">
            <a
              href={DOCS_URL}
              target="_blank"
              rel="noreferrer"
              onClick={onNavigate}
              data-testid="app-nav-docs"
              className="app-sidebar-link focus-visible:outline-ring outline-none focus-visible:outline-1"
            >
              <PaletteIcon name="external" />
              {compact ? null : (
                <span className="app-sidebar-link-label truncate">Docs</span>
              )}
            </a>
          </nav>
        </>
      ) : null}
    </>
  );
}

async function loadBillingSummary([
  url,
  activeTeamId,
]: [string, string | null, "sidebar"]): Promise<CapacityBillingSummaryV2> {
  const response = await fetch(url, {
    headers: getActiveTeamRequestHeaders(undefined, activeTeamId),
  });
  if (!response.ok) throw new Error("Failed to load billing summary");
  return (await response.json()) as CapacityBillingSummaryV2;
}

/** Plan and inference balance; links to billing. Hidden while self-hosted. */
export function SidebarBilling({ scope }: { scope: string }) {
  const providedActiveTeamId = useActiveTeamId();
  const { memberships, isLoading: membershipsLoading } = useMemberships();
  const routeTeam = useMemo(
    () => memberships.teams.find((team) => team.slug === scope) ?? null,
    [memberships.teams, scope]
  );
  const routeIsPersonalScope = memberships.personal.slug === scope;
  const activeBillingTeamId = providedActiveTeamId ?? routeTeam?.id ?? null;
  // Only fetch billing once the route scope resolves to the personal account
  // or a known membership; an unknown team slug must not fall back to
  // personal-scope billing.
  const scopeResolved =
    Boolean(providedActiveTeamId) || routeIsPersonalScope || Boolean(routeTeam);
  const selfHosted = useSelfHostedMode();
  const shouldLoadBilling =
    !selfHosted && Boolean(scope) && !membershipsLoading && scopeResolved;
  // "sidebar" isolates this SWR entry from the settings-page billing summary.
  const { data: billingSummary, error: billingError, isLoading: billingLoading } =
    useSWR<CapacityBillingSummaryV2>(
      shouldLoadBilling
        ? ["/api/billing/capacity", activeBillingTeamId, "sidebar"]
        : null,
      loadBillingSummary
    );
  const show =
    !selfHosted && Boolean(scope) && (membershipsLoading || scopeResolved);
  if (!show) return <span className="flex-1" />;
  const pending = membershipsLoading || billingLoading;
  const plan = pending
    ? "Plan loading"
    : billingError
      ? "Billing"
      : (billingSummary?.plan.name ?? "Billing");
  const balance = pending
    ? "Balance loading"
    : billingError
      ? "Summary unavailable"
      : formatHostedUsageSummary(billingSummary);
  return (
    <Link
      href={scopedHref(scope, "/settings/billing")}
      aria-label={
        billingSummary?.account.canManageBilling === false
          ? "View billing"
          : "Manage billing"
      }
      className="app-sidebar-billing app-sidebar-footer-label focus-visible:outline-ring outline-none focus-visible:outline-1"
    >
      <b>{plan}</b>
      <span className="truncate">{balance}</span>
    </Link>
  );
}

/** The same navigation inside the phone sheet: full labels, 40px rows. */
export function MobileSheetNav({
  primaryItems,
  adminItems,
  pathname,
  onNavigate,
  scope,
  header,
  footer,
}: {
  primaryItems: AppNavItem[];
  adminItems: AppNavItem[];
  pathname: string;
  onNavigate?: () => void;
  scope: string;
  header?: ReactNode;
  footer?: ReactNode;
}) {
  const { showSettings, backToMain, openSettings, settingsLinkRef } =
    useSettingsNavigation(scope, pathname);
  return (
    <div className="app-sidebar" data-compact="false">
      {header}
      {showSettings ? (
        <SettingsNavigation onBack={backToMain} onNavigate={onNavigate} />
      ) : (
        <PrimaryNav
          primaryItems={primaryItems}
          adminItems={adminItems}
          compact={false}
          pathname={pathname}
          onNavigate={onNavigate}
          openSettings={openSettings}
          settingsLinkRef={settingsLinkRef}
        />
      )}
      {footer}
    </div>
  );
}

export function AppSidebar() {
  const pathname = usePathname() || "";
  const { scope } = useParams<{ scope: string }>();
  const navItems = useMemo(() => buildAppNavItems(scope), [scope]);
  const primaryItems = navItems.filter((item) => item.section === "primary");
  const adminItems = navItems.filter((item) => item.section === "admin");
  // Command Center and an automation's editor open on the icon rail; the
  // expand control (or the sidebar shortcut) widens it for the visit.
  const railRoute =
    pathname === scopedHref(scope, "/control") ||
    isAutomationEditorPath(pathname, scope);
  const { showSettings, backToMain, openSettings, settingsLinkRef } =
    useSettingsNavigation(scope, pathname);
  const [collapsed, setCollapsed] = useState(false);
  const [controlExpanded, setControlExpanded] = useState(false);
  const compact = !showSettings && (railRoute ? !controlExpanded : collapsed);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true");
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const toggle = () => {
    if (railRoute) {
      setControlExpanded(compact);
      return;
    }
    setCollapsed(!compact);
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(!compact));
  };
  useAppSidebarToggle(toggle);

  return (
    <aside
      className="app-sidebar"
      data-compact={compact ? "true" : "false"}
      data-settings={showSettings ? "true" : "false"}
      data-testid="app-sidebar"
    >
      {showSettings ? (
        <SettingsNavigation onBack={backToMain} />
      ) : (
        <PrimaryNav
          primaryItems={primaryItems}
          adminItems={adminItems}
          compact={compact}
          pathname={pathname}
          openSettings={openSettings}
          settingsLinkRef={settingsLinkRef}
        />
      )}
      <div className="app-sidebar-foot">
        {compact ? null : <SidebarBilling scope={scope} />}
        {showSettings ? null : (
          <button
            type="button"
            data-testid="app-sidebar-toggle"
            aria-label={compact ? "Expand navigation" : "Collapse navigation"}
            onClick={toggle}
            className="app-sidebar-toggle text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring size-7 shrink-0 items-center justify-center rounded-full outline-none focus-visible:outline-2"
          >
            <SidebarCollapse className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </aside>
  );
}
