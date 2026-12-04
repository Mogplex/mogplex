import * as React from "react";

const MOBILE_BREAKPOINT = 768;

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>();

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };
    mql.addEventListener("change", onChange);
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return Boolean(isMobile);
}

/** Below 1024px the app shell collapses to its phone layout (menu sheet, summary status row). */
const COMPACT_SHELL_BREAKPOINT = 1024;

export function useIsCompactShell() {
  const [compact, setCompact] = React.useState<boolean | undefined>();

  React.useEffect(() => {
    const mql = window.matchMedia(
      `(max-width: ${COMPACT_SHELL_BREAKPOINT - 1}px)`
    );
    const onChange = () => {
      setCompact(window.innerWidth < COMPACT_SHELL_BREAKPOINT);
    };
    mql.addEventListener("change", onChange);
    setCompact(window.innerWidth < COMPACT_SHELL_BREAKPOINT);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return Boolean(compact);
}
