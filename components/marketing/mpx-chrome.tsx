"use client";

/* Shared chrome for every mpx marketing surface: the header (links + mobile
   menu), footer, and theme menu are defined once here so the landing, the
   subpages and the legal pages can never drift apart. The header carries the
   same links, lockup and actions as the auth header (components/auth). Hash
   links are root-relative (/#run) so they work from any route. */

import Link from "next/link";
import { useEffect, useState } from "react";

import { MogplexLockup } from "@/components/brand/mogplex-lockup";
import { MogplexMark } from "@/components/brand/mogplex-mark";

import "./landing-v2.css";
import "./marketing-chrome.css";

import { GITHUB_URL } from "./mpx-chrome-constants";

export { Eyebrow } from "./mpx-static";
export { ArrowRight } from "./mpx-chrome-icons";
export { MpxFooter, ThemeMenu } from "./mpx-chrome-footer";
export { GITHUB_URL, SELF_HOSTING_URL } from "./mpx-chrome-constants";

/** The board's header links; the auth header lists the same set. */
const NAV_LINKS = [
  { label: "Platform", href: "/#capabilities" },
  { label: "Developers", href: "/#run" },
  { label: "Pricing", href: "/pricing" },
  { label: "Docs", href: "https://docs.mogplex.com" },
  { label: "Changelog", href: `${GITHUB_URL}/releases` },
  { label: "GitHub", href: GITHUB_URL },
] as const;

function NavLink({
  link,
  onNavigate,
}: {
  link: (typeof NAV_LINKS)[number];
  onNavigate?: () => void;
}) {
  if (link.href.startsWith("http"))
    return (
      <a href={link.href} onClick={onNavigate}>
        {link.label}
      </a>
    );
  return (
    <Link href={link.href} onClick={onNavigate}>
      {link.label}
    </Link>
  );
}

/* ── header ───────────────────────────────────────────────────── */

export function MpxHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobile = () => setMobileOpen(false);

  useEffect(() => {
    document.body.classList.toggle("mpx-menu-open", mobileOpen);
    if (!mobileOpen)
      return () => document.body.classList.remove("mpx-menu-open");
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.classList.remove("mpx-menu-open");
    };
  }, [mobileOpen]);

  return (
    <header className="mkt-header">
      <nav className="mkt-nav" aria-label="Primary navigation">
        <Link href="/" className="mkt-brand" aria-label="Mogplex home">
          <MogplexLockup aria-hidden className="mkt-brand-lockup" />
          <MogplexMark tight className="mkt-brand-mark" />
        </Link>

        <div className="mkt-links">
          {NAV_LINKS.map((link) => (
            <NavLink key={link.label} link={link} />
          ))}
        </div>

        <Link
          className="mpx-button is-ghost is-small mkt-signin"
          href="/login"
        >
          Log in
        </Link>
        <Link
          className="mpx-button is-primary is-small mkt-start"
          href="/signup"
        >
          Sign up
        </Link>
        <button
          type="button"
          className="mkt-toggle"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          onClick={() => setMobileOpen((open) => !open)}
        >
          <span />
          <span />
        </button>
      </nav>
      <nav
        id="mobile-nav"
        className="mkt-mobile-nav"
        hidden={!mobileOpen}
        aria-label="Mobile navigation"
      >
        {NAV_LINKS.map((link) => (
          <NavLink key={link.label} link={link} onNavigate={closeMobile} />
        ))}
        <Link href="/login" onClick={closeMobile}>
          Log in
        </Link>
      </nav>
    </header>
  );
}
