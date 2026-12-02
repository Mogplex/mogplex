"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import useSWR from "swr";
import {
  getActiveTeamRequestHeaders,
  useActiveTeamId,
} from "@/components/active-scope-provider";
import { useMemberships } from "@/hooks/use-memberships";
import {
  Activity,
  ArrowUpCircle,
  Cpu,
  Coins,
  GitPullRequest,
  Group,
  Link as LinkIcon,
  NavArrowRight,
  Repeat,
  Search,
  Server,
  Settings,
  SidebarCollapse,
  SidebarExpand,
  Terminal,
} from "iconoir-react";
import {
  buildAppNavItems,
  isAppNavItemActive,
  type AppNavItem,
  type AppNavItemId,
} from "@/lib/app-navigation";
import { formatUsd } from "@/lib/billing/catalog";
import type { CapacityBillingSummaryV2 } from "@/lib/billing/capacity-summary-types";
import { scopedHref } from "@/lib/scoped-href";
import { SettingsNavigation } from "@/components/settings/settings-navigation";
import { useSettingsNavigation } from "@/hooks/use-settings-navigation";
import { useSelfHostedMode } from "@/components/self-hosted-provider";
import { useAppSidebarToggle } from "@/hooks/use-app-shortcuts";
import { isAutomationEditorPath } from "@/lib/automations-route";

const SIDEBAR_WIDTH_KEY = "mogplex.appSidebar.width";
const SIDEBAR_COLLAPSED_KEY = "mogplex.appSidebar.collapsed";
const DEFAULT_WIDTH = 272;
const MIN_WIDTH = 64;
const COMPACT_THRESHOLD = 120;
const MAX_WIDTH = 320;
const SETTINGS_MIN_WIDTH = 240;

const NAV_ICONS = {
  control: Terminal,
  automations: Repeat,
  sandboxes: Server,
  delivery: GitPullRequest,
  observe: Activity,
  agents: Group,
  models: Cpu,
  connections: LinkIcon,
  settings: Settings,
} satisfies Record<AppNavItemId, typeof Terminal>;

function clampWidth(value: number) {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, value));
}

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
  const Icon = NAV_ICONS[item.id];
  const active = isAppNavItemActive(pathname, item.match);
  return (
    <Link
      href={item.href}
      ref={linkRef}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-label={compact ? item.label : undefined}
      title={compact ? item.label : undefined}
      data-testid={`app-nav-${item.id}`}
      className={`app-sidebar-link flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
        active
          ? "is-active bg-sidebar-accent text-sidebar-foreground"
          : "text-secondary-foreground hover:bg-muted hover:text-sidebar-foreground"
      }`}
    >
      <Icon className="size-5 shrink-0" strokeWidth={1.5} />
      {compact ? null : (
        <span className="app-sidebar-link-label truncate">{item.label}</span>
      )}
      {item.id === "settings" && !compact && <NavArrowRight className="ml-auto size-4 shrink-0" aria-hidden="true" />}
    </Link>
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

export function AppSidebar() {
  const pathname = usePathname() || "";
  const { scope } = useParams<{ scope: string }>();
  const providedActiveTeamId = useActiveTeamId();
  const { memberships, isLoading: membershipsLoading } = useMemberships();
  const routeTeam = useMemo(
    () => memberships.teams.find((team) => team.slug === scope) ?? null,
    [memberships.teams, scope]
  );
  const routeIsPersonalScope = memberships.personal.slug === scope;
  const activeBillingTeamId = useMemo(() => {
    if (providedActiveTeamId) return providedActiveTeamId;
    return routeTeam?.id ?? null;
  }, [providedActiveTeamId, routeTeam]);
  const navItems = useMemo(() => buildAppNavItems(scope), [scope]);
  const primaryItems = navItems.filter((item) => item.section === "primary");
  const adminItems = navItems.filter((item) => item.section === "admin");
  // Only fetch billing once the route scope resolves to the personal account
  // or a known membership — an unknown team slug must not fall back to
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
  const showBillingCard =
    !selfHosted && Boolean(scope) && (membershipsLoading || scopeResolved);
  const billingPending = membershipsLoading || billingLoading;
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const [controlExpanded, setControlExpanded] = useState(false);
  // Command Center and an automation's editor open on the icon rail; the
  // expand control (or the sidebar shortcut) widens it.
  const railRoute =
    pathname === scopedHref(scope, "/control") ||
    isAutomationEditorPath(pathname, scope);
  const { showSettings, backToMain, openSettings, settingsLinkRef } = useSettingsNavigation(scope, pathname);
  const [resizing, setResizing] = useState(false);
  const activePointerId = useRef<number | null>(null);
  const effectiveWidth = railRoute && !controlExpanded && !showSettings ? MIN_WIDTH : width;
  const compact = !showSettings && effectiveWidth <= COMPACT_THRESHOLD;

  useEffect(() => {
    const storedWidth = Number(window.localStorage.getItem(SIDEBAR_WIDTH_KEY));
    const storedCollapsed = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
    const frame = window.requestAnimationFrame(() => {
      if (Number.isFinite(storedWidth) && storedWidth > 0) {
        const nextWidth = clampWidth(storedWidth);
        setWidth(storedCollapsed === "true" ? MIN_WIDTH : nextWidth);
      } else if (storedCollapsed === "true") {
        setWidth(MIN_WIDTH);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!resizing) return;

    const onPointerMove = (event: PointerEvent) => {
      if (
        activePointerId.current !== null &&
        event.pointerId !== activePointerId.current
      ) {
        return;
      }
      const nextWidth = clampWidth(event.clientX);
      setWidth(nextWidth);
      window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(nextWidth));
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "false");
    };
    const stopResizing = () => {
      activePointerId.current = null;
      setResizing(false);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stopResizing);
    window.addEventListener("pointercancel", stopResizing);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stopResizing);
      window.removeEventListener("pointercancel", stopResizing);
    };
  }, [resizing]);

  useAppSidebarToggle(() => {
    if (compact) {
      const stored = Number(window.localStorage.getItem(SIDEBAR_WIDTH_KEY));
      setControlExpanded(true);
      if (width <= COMPACT_THRESHOLD) setWidth(stored > COMPACT_THRESHOLD ? clampWidth(stored) : DEFAULT_WIDTH);
    } else if (railRoute) setControlExpanded(false);
    else setWidth(MIN_WIDTH);
    if (!railRoute) window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(!compact));
  });

  function resizeFromKeyboard(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    setControlExpanded(true);
      const direction = event.key === "ArrowLeft" ? -8 : 8;
      setWidth(() => {
        const next = clampWidth(effectiveWidth + direction);
        window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(next));
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "false");
        return next;
    });
  }

  return (
    <aside
      className="app-sidebar relative hidden h-full shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex"
      data-compact={compact ? "true" : "false"}
      data-resizing={resizing ? "true" : "false"}
      data-testid="app-sidebar"
      style={{ width: showSettings ? Math.max(width, SETTINGS_MIN_WIDTH) : effectiveWidth }}
    >
      {railRoute && !showSettings ? <div className="flex h-12 shrink-0 items-center justify-end px-3">
        <button type="button" aria-label={compact ? "Expand navigation" : "Collapse navigation"} onClick={() => { setControlExpanded(compact); if (compact && width <= COMPACT_THRESHOLD) setWidth(DEFAULT_WIDTH); }} className="rounded p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
          {compact ? <SidebarExpand className="size-4" /> : <SidebarCollapse className="size-4" />}
        </button>
      </div> : <div className="app-sidebar-header h-[20px] shrink-0" aria-hidden="true" />}

      {compact ? null : (
        <div className="px-5 pb-5">
          <button
            type="button"
            className="flex h-9 w-full items-center gap-3 rounded-lg border border-border bg-input px-3 text-left text-sm text-muted-foreground transition-colors hover:border-border-dim hover:text-foreground"
          >
            <Search className="size-4" strokeWidth={1.6} />
            <span>Search</span>
          </button>
        </div>
      )}

      {showSettings ? (
        <SettingsNavigation onBack={backToMain} />
      ) : <>
      <nav
        className={`flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto py-0 ${compact ? "px-2" : "px-4"}`}
        aria-label="Primary"
      >
        {primaryItems.map((item) => (
          <SidebarNavLink
            key={item.id}
            item={item}
            compact={compact}
            pathname={pathname}
          />
        ))}
      </nav>

      <nav
        className={`mb-2 flex flex-col gap-1 border-t border-sidebar-border pt-2 ${compact ? "px-2" : "px-4"}`}
        aria-label="Admin"
      >
        {adminItems.map((item) => (
          <SidebarNavLink
            key={item.id}
            item={item}
            compact={compact}
            pathname={pathname}
            onClick={item.id === "settings" ? openSettings : undefined}
            linkRef={item.id === "settings" ? settingsLinkRef : undefined}
          />
        ))}
      </nav>
      </>}

      {!compact && showBillingCard ? (
        <div className="app-sidebar-footer mx-5 mb-5 overflow-hidden rounded-lg border border-sidebar-border bg-card px-4 py-4 text-sm">
          <div className="app-sidebar-footer-label space-y-3">
              <div>
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <Coins className="size-4 shrink-0" strokeWidth={1.5} />
                  {billingPending
                    ? "Plan loading"
                    : billingError
                      ? "Billing"
                      : (billingSummary?.plan.name ?? "Billing")}
                </div>
                <div className="mt-2 text-xs text-secondary-foreground">
                  {billingPending
                    ? "Balance loading"
                    : billingError
                      ? "Summary unavailable"
                      : formatHostedUsageSummary(billingSummary)}
                </div>
              </div>
              <Link
                href={scopedHref(scope, "/settings/billing")}
                className="flex items-center gap-1.5 text-xs text-secondary-foreground hover:text-foreground"
              >
                <ArrowUpCircle className="size-3.5 shrink-0" strokeWidth={1.5} />
                {billingSummary?.account.canManageBilling === false
                  ? "View billing"
                  : "Manage billing"}
              </Link>
            </div>
        </div>
      ) : null}

      {!showSettings && <div
        role="separator"
        aria-label="Resize app navigation"
        aria-orientation="vertical"
        aria-valuemin={MIN_WIDTH}
        aria-valuemax={MAX_WIDTH}
        aria-valuenow={Math.round(effectiveWidth)}
        tabIndex={0}
        data-testid="app-sidebar-resizer"
        onKeyDown={resizeFromKeyboard}
        onDoubleClick={() => {
          setControlExpanded(true);
          setWidth(DEFAULT_WIDTH);
          window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(DEFAULT_WIDTH));
        }}
        onPointerDown={(event) => {
          setWidth(effectiveWidth);
          setControlExpanded(true);
          activePointerId.current = event.pointerId;
          setResizing(true);
        }}
        className="app-sidebar-resizer absolute inset-y-0 -right-1 z-30 w-2 cursor-col-resize touch-none outline-none"
      />}
    </aside>
  );
}
