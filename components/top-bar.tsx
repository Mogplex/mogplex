"use client";
import React from "react";
import { useMemo, useState } from "react";
import { Menu, Search } from "iconoir-react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { scopedHref } from "@/lib/scoped-href";
import useSWR from "swr";
import { useUser } from "@/hooks/use-user";
import { ScopeButton, ScopeMenuItems } from "@/components/scope-switcher";
import { useMemberships } from "@/hooks/use-memberships";
import { SlackFill } from "@/components/settings/icons";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { MogplexMark } from "@/components/brand/mogplex-mark";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCommandPalette } from "@/components/command-palette-provider";
import { ShortcutKeys } from "@/components/keyboard-shortcut-keys";
import {
  buildAppNavItems,
  isAppNavItemActive,
} from "@/lib/app-navigation";
import { PERSONAL_SETTINGS, TEAM_SETTINGS } from "@/lib/settings-navigation";
import { MobileSheetNav, SidebarBilling } from "@/components/app-sidebar";
import { useShellChrome } from "@/hooks/use-shell-chrome";
import "./top-bar-chrome.css";

import { DOCS_URL } from "@/components/docs-url";

type SlackInstallationsResponse = {
  installations: Array<{ teamId: string; teamName: string | null }>;
};

const fetchSlackInstallations = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`Slack installations API ${response.status}`);
  return response.json() as Promise<SlackInstallationsResponse>;
};

/** The page name shown in the phone chrome, from the navigation that owns the route. */
function shellTitle(pathname: string, scope: string) {
  const settingsPath = scopedHref(scope, "/settings");
  if (pathname === settingsPath || pathname.startsWith(`${settingsPath}/`)) {
    const section = pathname.slice(settingsPath.length + 1).split("/")[0];
    const item = [...PERSONAL_SETTINGS, ...TEAM_SETTINGS].find(
      (entry) => entry.id === section
    );
    return item?.label ?? "Settings";
  }
  const item = buildAppNavItems(scope).find((entry) =>
    isAppNavItemActive(pathname, entry.match)
  );
  return item?.label ?? "Mogplex";
}

function initials(user: { github_username?: string | null; email?: string | null }) {
  const source = user.github_username || user.email || "";
  return source.slice(0, 2).toUpperCase() || "ME";
}

function useSlackMenu(enabled: boolean) {
  const { data, error, isLoading } = useSWR<SlackInstallationsResponse>(
    enabled ? "/api/integrations/slack/installations" : null,
    fetchSlackInstallations
  );
  const installation = data?.installations[0] ?? null;
  const teamLabel = installation?.teamName || installation?.teamId;
  return {
    connected: Boolean(installation),
    disabled: isLoading || Boolean(error),
    label: isLoading
      ? "Slack"
      : error
        ? "Slack unavailable"
        : teamLabel
          ? `Connected: ${teamLabel}`
          : "Connect Slack",
  };
}

export function TopBar() {
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const { user, logout, isLoading } = useUser();
  const pathname = usePathname() || "";
  const router = useRouter();
  const { scope } = useParams<{ scope: string }>();
  const navItems = useMemo(() => buildAppNavItems(scope), [scope]);
  const primaryItems = navItems.filter((item) => item.section === "primary");
  const adminItems = navItems.filter((item) => item.section === "admin");
  const { open: openCommandPalette, openShortcuts } = useCommandPalette();
  const { memberships } = useMemberships({ enabled: Boolean(user) });
  // Personal scope wins, matching the project switcher's resolution.
  const activeTeam =
    scope && scope !== memberships.personal.slug
      ? memberships.teams.find((team) => team.slug === scope)
      : undefined;
  const slack = useSlackMenu(Boolean(user));
  const githubPrimaryAction =
    user?.github_primary_action ||
    (!user?.github_connected
      ? {
          label: user?.github_app_available
            ? "Install GitHub App"
            : "Connect GitHub",
          href: "/api/auth/github",
        }
      : null);
  const closeNavigation = () => setNavigationOpen(false);
  const chromeTitle = useShellChrome((state) => state.title);
  const chromeAction = useShellChrome((state) => state.action);

  return (
    <div className="app-topbar contents">
      <Sheet open={navigationOpen} onOpenChange={setNavigationOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            aria-label="Open navigation"
            className="app-chrome-menu text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring items-center justify-center rounded-full outline-none focus-visible:outline-1"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
        </SheetTrigger>
        <SheetContent
          side="left"
          resizable={false}
          className="app-nav-sheet"
          style={{ width: 288 }}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <MobileSheetNav
            scope={scope}
            primaryItems={primaryItems}
            adminItems={adminItems}
            pathname={pathname}
            onNavigate={closeNavigation}
            header={
              <>
                <div className="app-sidebar-head">
                  <Link
                    href={scopedHref(scope, "/control")}
                    aria-label="Mogplex home"
                    onClick={closeNavigation}
                    className="app-chrome-mark"
                  >
                    <MogplexMark className="size-7" />
                  </Link>
                  <ScopeButton
                    onScopeSelected={closeNavigation}
                    testIdPrefix="nav-sheet"
                  />
                </div>
                <button
                  type="button"
                  className="app-search-pill app-sidebar-search"
                  onClick={() => {
                    closeNavigation();
                    openCommandPalette();
                  }}
                >
                  <Search aria-hidden="true" />
                  <span>Search</span>
                  <Kbd>⌘K</Kbd>
                </button>
              </>
            }
            footer={
              <div className="app-sidebar-foot">
                <SidebarBilling scope={scope} />
              </div>
            }
          />
        </SheetContent>
      </Sheet>

      <ScopeButton />
      <span className="app-chrome-title">
        {chromeTitle ?? shellTitle(pathname, scope)}
      </span>
      <span className="app-chrome-spacer" />
      {chromeAction ? (
        <span className="app-chrome-action">{chromeAction}</span>
      ) : null}

      <button
        type="button"
        onClick={openCommandPalette}
        className="app-search-pill focus-visible:outline-ring outline-none focus-visible:outline-1"
      >
        <Search aria-hidden="true" />
        <span>Search</span>
        <Kbd>⌘K</Kbd>
      </button>

      {user &&
        githubPrimaryAction &&
        githubPrimaryAction.href === "/api/auth/github" && (
          <Button variant="secondary" size="sm" asChild className="max-lg:hidden">
            <a
              href={githubPrimaryAction.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {githubPrimaryAction.label}
            </a>
          </Button>
        )}

      {isLoading ? (
        <span className="app-avatar animate-pulse" aria-hidden="true" />
      ) : user ? (
        <DropdownMenu open={userMenuOpen} onOpenChange={setUserMenuOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={
                activeTeam ? `User menu, ${activeTeam.name} team` : "User menu"
              }
              className="app-avatar focus-visible:outline-ring outline-none focus-visible:outline-1"
            >
              {user.avatar_url ? (
                <img src={user.avatar_url} alt="" />
              ) : (
                <span aria-hidden="true">{initials(user)}</span>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="mogplex-account-menu w-60"
          >
            <DropdownMenuLabel className="font-normal">
              <div className="text-foreground text-sm font-medium">
                {user.github_username || "User"}
              </div>
              <div className="text-muted-foreground truncate text-xs">
                {user.email || ""}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <ScopeMenuItems onScopeSelected={() => setUserMenuOpen(false)} />
            <DropdownMenuSeparator />
            {slack.disabled ? (
              <DropdownMenuItem disabled>
                <SlackFill size={16} aria-hidden="true" className="shrink-0" />
                <span className="truncate">{slack.label}</span>
              </DropdownMenuItem>
            ) : slack.connected ? (
              <DropdownMenuItem
                onSelect={() => router.push(scopedHref(scope, "/connections"))}
              >
                <SlackFill size={16} aria-hidden="true" className="shrink-0" />
                <span className="truncate">{slack.label}</span>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem asChild>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth start endpoint, needs full-page navigation */}
                <a href="/api/integrations/slack/install">
                  <SlackFill size={16} aria-hidden="true" className="shrink-0" />
                  <span className="truncate">{slack.label}</span>
                </a>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={() => router.push(scopedHref(scope, "/settings"))}
            >
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={openCommandPalette}>
              Command Palette
              <span className="text-muted-foreground ml-auto text-xs">⌘K</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={openShortcuts}>
              Keyboard Shortcuts
              <ShortcutKeys id="keyboard-shortcuts" className="ml-auto" />
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a
                href={DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="user-menu-docs"
              >
                Docs
                <span className="text-muted-foreground ml-auto text-xs">↗</span>
              </a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <div
              className="flex items-center justify-center px-2 py-1.5"
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                // Only swallow keys that would otherwise close the dropdown
                // when the user activates a switcher button. Tab, arrow keys,
                // and Escape continue to bubble so Radix can manage focus
                // and dismissal.
                if (event.key === "Enter" || event.key === " ") {
                  event.stopPropagation();
                }
              }}
            >
              <ThemeSwitcher />
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={logout}>Logout</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- hard nav so logged-out cookies clear
        <a
          href="/login"
          className="text-muted-foreground hover:text-foreground text-sm"
        >
          Reconnect
        </a>
      )}
    </div>
  );
}
