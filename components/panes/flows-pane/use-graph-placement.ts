"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { ReactFlowInstance } from "@xyflow/react";
import { openingViewport } from "@/lib/flows/fit-view";
import { placeGraphForPhone } from "./phone-canvas-chrome";
import type { FlowCanvasNode } from "@/lib/flows/editor";

type Place = (width: number, height: number) => void;

/**
 * How a flow is framed when it opens: the phone's 60% placement, or on a
 * desktop the opening viewport (100% at most, 80% at least). A placement asked
 * for while the canvas tab is hidden, such as leaving a replay through Runs,
 * waits until the canvas is visible again and has a width.
 */
export function useGraphPlacement(
  canvasRef: RefObject<HTMLDivElement | null>,
  canvasVisible: boolean
) {
  const pending = useRef<Place | null>(null);

  const placeWhenVisible = useCallback(
    (place: Place) => {
      const canvas = canvasRef.current;
      const width = canvas?.clientWidth ?? 0;
      if (!canvas || width === 0) {
        pending.current = place;
        return;
      }
      pending.current = null;
      place(width, canvas.clientHeight);
    },
    [canvasRef]
  );

  const fitGraphForPhone = useCallback(
    (instance: ReactFlowInstance<FlowCanvasNode>) => {
      placeWhenVisible((width) => placeGraphForPhone(instance, width));
    },
    [placeWhenVisible]
  );

  const openGraph = useCallback(
    (instance: ReactFlowInstance<FlowCanvasNode>) => {
      placeWhenVisible((width, height) => {
        const nodes = instance.getNodes();
        if (nodes.length === 0) return;
        void instance.setViewport(
          openingViewport(instance.getNodesBounds(nodes), { width, height })
        );
      });
    },
    [placeWhenVisible]
  );

  useEffect(() => {
    const place = pending.current;
    if (!canvasVisible || !place) return;
    const frame = requestAnimationFrame(() => placeWhenVisible(place));
    return () => cancelAnimationFrame(frame);
  }, [canvasVisible, placeWhenVisible]);

  return { fitGraphForPhone, openGraph };
}
