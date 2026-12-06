"use client";

import { useEffect, useState } from "react";

/** The automations-list board shows its detail card from 1280px. */
const WIDE_QUERY = "(min-width: 1280px)";

/** True while the window is wide enough for the list's detail card. */
export function useWideList() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(WIDE_QUERY);
    const onChange = () => setWide(query.matches);
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return wide;
}
