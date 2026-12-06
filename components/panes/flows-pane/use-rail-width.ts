"use client";

import { useEffect, useState } from "react";

/** The shell's rail breakpoint, 1024 to 1279px, where the board folds the node library to its strip. */
const RAIL_QUERY = "(min-width: 1024px) and (max-width: 1279px)";

/** True while the window is at the shell's rail width. */
export function useRailWidth() {
  const [rail, setRail] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(RAIL_QUERY);
    const onChange = () => setRail(query.matches);
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return rail;
}
