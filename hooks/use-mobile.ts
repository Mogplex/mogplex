import * as React from "react";

/**
 * Below 1024px the app shell collapses to its phone layout (menu sheet,
 * summary status row). The design has one compact breakpoint, so every
 * "is this a phone" check in the app uses it.
 */
const COMPACT_SHELL_BREAKPOINT = 1024;

function useBelow(breakpoint: number) {
  const [below, setBelow] = React.useState<boolean | undefined>();

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const onChange = () => {
      setBelow(window.innerWidth < breakpoint);
    };
    mql.addEventListener("change", onChange);
    setBelow(window.innerWidth < breakpoint);
    return () => mql.removeEventListener("change", onChange);
  }, [breakpoint]);

  return Boolean(below);
}

/** True below the app's compact breakpoint (1024px), where the shell is the phone layout. */
export function useIsMobile() {
  return useBelow(COMPACT_SHELL_BREAKPOINT);
}

/** The app shell's phone layout: the same 1024px breakpoint as `useIsMobile`. */
export function useIsCompactShell() {
  return useBelow(COMPACT_SHELL_BREAKPOINT);
}
