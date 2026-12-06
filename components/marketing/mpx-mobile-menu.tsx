"use client";

/* The phone menu: a fixed, full-viewport overlay under the sticky header, so
   opening it never moves the page. The motion lives in marketing-chrome.css
   (fade in, links stagger up, actions settle last; a quicker fade out). Here:
   scroll lock, Escape, a focus trap over the toggle and the menu, focus back
   on the toggle, and closing on a link tap or when the viewport outgrows the
   menu. */

import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type RefObject } from "react";

type MenuLink = { label: string; href: string };

const WIDE_VIEWPORT = "(width > 1024px)";

function focusablesIn(menu: HTMLElement, toggle: HTMLElement | null) {
  const inMenu = Array.from(menu.querySelectorAll<HTMLElement>("a[href]"));
  return toggle ? [toggle, ...inMenu] : inMenu;
}

/** Keeps Tab and Shift+Tab cycling over the toggle and the menu's links. */
function trapTab(
  event: KeyboardEvent,
  menu: HTMLElement,
  toggle: HTMLElement | null
) {
  const focusables = focusablesIn(menu, toggle);
  const first = focusables[0];
  const last = focusables.at(-1);
  if (!first || !last) return;
  const active = document.activeElement;
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
    return;
  }
  if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * The overlay's behaviour while it is open: locks page scroll (padding stands
 * in for the scrollbar, so nothing shifts), closes on Escape or a wide
 * viewport, traps Tab, and hands focus back to the toggle on Escape.
 */
function useOpenMenu(
  open: boolean,
  onClose: () => void,
  menuRef: RefObject<HTMLElement | null>,
  toggleRef: RefObject<HTMLButtonElement | null>
) {
  useEffect(() => {
    const root = document.documentElement;
    if (!open) {
      root.classList.remove("mpx-menu-open");
      return;
    }
    // Hold the scrollbar's width as padding so locking scroll moves nothing.
    const scrollbar = window.innerWidth - root.clientWidth;
    root.style.setProperty("--mpx-scrollbar-gap", `${scrollbar}px`);
    root.classList.add("mpx-menu-open");

    menuRef.current?.querySelector<HTMLElement>("a[href]")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      const menu = menuRef.current;
      if (event.key === "Escape") {
        onClose();
        toggleRef.current?.focus();
        return;
      }
      if (event.key === "Tab" && menu) trapTab(event, menu, toggleRef.current);
    };
    const wide = window.matchMedia(WIDE_VIEWPORT);
    const onWide = () => {
      if (wide.matches) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    wide.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      wide.removeEventListener("change", onWide);
      root.classList.remove("mpx-menu-open");
      root.style.removeProperty("--mpx-scrollbar-gap");
    };
  }, [open, onClose, menuRef, toggleRef]);
}

function MenuLinkItem({
  link,
  index,
  onClose,
}: {
  link: MenuLink;
  index: number;
  onClose: () => void;
}) {
  const style = { "--i": index } as CSSProperties;
  if (link.href.startsWith("http"))
    return (
      <a href={link.href} style={style} onClick={onClose}>
        {link.label}
      </a>
    );
  return (
    <Link href={link.href} style={style} onClick={onClose}>
      {link.label}
    </Link>
  );
}

/** The full-screen phone menu; rendered beside the header, not inside it. */
export function MpxMobileMenu({
  links,
  open,
  onClose,
  toggleRef,
}: {
  links: readonly MenuLink[];
  open: boolean;
  onClose: () => void;
  toggleRef: RefObject<HTMLButtonElement | null>;
}) {
  const menuRef = useRef<HTMLElement>(null);
  useOpenMenu(open, onClose, menuRef, toggleRef);

  return (
    <nav
      ref={menuRef}
      id="mobile-nav"
      className="mkt-mobile-nav"
      hidden={!open}
      aria-label="Mobile navigation"
    >
      <div className="mkt-menu-links">
        {links.map((link, index) => (
          <MenuLinkItem
            key={link.label}
            link={link}
            index={index}
            onClose={onClose}
          />
        ))}
      </div>
      <div
        className="mkt-menu-actions"
        style={{ "--i": links.length } as CSSProperties}
      >
        <Link
          className="mpx-button is-primary"
          href="/signup"
          onClick={onClose}
        >
          Sign up
        </Link>
        <Link className="mpx-button" href="/login" onClick={onClose}>
          Log in
        </Link>
      </div>
    </nav>
  );
}
