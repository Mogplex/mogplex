"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type SubNavItem = {
  id: string;
  href: string;
  label: ReactNode;
  count?: number;
  /** `prefix` marks the tab current for every route under its href. */
  match?: "exact" | "prefix";
  /** Test id for the tab; defaults to `subnav-<id>`. */
  testId?: string;
};

function pathOf(href: string) {
  const end = href.search(/[?#]/);
  return end === -1 ? href : href.slice(0, end);
}

export function isSubNavItemCurrent(item: SubNavItem, pathname: string) {
  const target = pathOf(item.href);
  if (pathname === target) return true;
  return item.match === "prefix" && pathname.startsWith(`${target}/`);
}

/**
 * Second-level navigation under a page head: 28px tabs, the current one on
 * the wash with a hairline ring. Scrolls sideways below 1024 instead of
 * wrapping.
 */
export function SubNav({
  items,
  label,
  className,
}: {
  items: SubNavItem[];
  label: string;
  className?: string;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className={cn("app-subnav", className)}>
      {items.map((item) => {
        const current = isSubNavItemCurrent(item, pathname);
        return (
          <Link
            key={item.id}
            href={item.href}
            className="app-tab"
            aria-current={current ? "page" : undefined}
            data-testid={item.testId ?? `subnav-${item.id}`}
          >
            {item.label}
            {item.count !== undefined ? (
              <span className="app-count">{item.count}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
