"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import "./settings-tab-strip.css";

const EDGE_SLACK_PX = 1;
const REVEAL_MARGIN_PX = 24;

/**
 * One-row tab list that scrolls sideways when the drawer is too narrow for
 * every tab, with fades marking the clipped edges. It never wraps: wrapped
 * rows stretched the triggers to the list's full height and spilled the
 * extra rows over the form below.
 */
export function SettingsTabStrip({
  tabs,
  value,
}: {
  tabs: readonly { id: string; label: string }[];
  value: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const maxScroll = list.scrollWidth - list.clientWidth;
    setEdges({
      start: list.scrollLeft > EDGE_SLACK_PX,
      end: list.scrollLeft < maxScroll - EDGE_SLACK_PX,
    });
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", measure);
    };
  }, [measure]);

  // Bring the selected tab into view, e.g. when a deep link opens Snapshot.
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[data-state="active"]');
    if (!list || !active) return;
    const start = active.offsetLeft;
    const end = start + active.offsetWidth;
    if (start < list.scrollLeft) {
      list.scrollTo({ left: start - REVEAL_MARGIN_PX });
    } else if (end > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: end - list.clientWidth + REVEAL_MARGIN_PX });
    }
  }, [value]);

  const fade =
    "pointer-events-none absolute inset-y-0 w-8 from-muted to-transparent transition-opacity duration-150";

  return (
    <div className="settings-tabs relative mx-3 mt-2 shrink-0">
      <TabsList
        ref={listRef}
        className="relative w-full justify-start overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id} className="flex-none">
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      <span
        aria-hidden="true"
        className={cn(fade, "left-0 rounded-l-lg bg-gradient-to-r", edges.start ? "opacity-100" : "opacity-0")}
      />
      <span
        aria-hidden="true"
        className={cn(fade, "right-0 rounded-r-lg bg-gradient-to-l", edges.end ? "opacity-100" : "opacity-0")}
      />
    </div>
  );
}
