import { useLayoutEffect, type RefObject } from "react";

/** The canvas gutter the composer keeps from the minimap. */
const CANVAS_GUTTER = 16;

/**
 * Keeps a bottom-centred canvas overlay clear of the minimap in the bottom
 * left corner. The overlay stays centred when it is already clear, and moves
 * right by just enough (via `--composer-shift`) when it is not and there is
 * room on the right; otherwise it stays centred.
 */
export function useClearOfMinimap(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const overlay = ref.current;
    const canvas = overlay?.offsetParent;
    if (!overlay || !(canvas instanceof HTMLElement)) return;

    const place = () => {
      overlay.style.removeProperty("--composer-shift");
      const minimap = canvas.querySelector<HTMLElement>(".react-flow__minimap");
      // Hidden below xl: nothing to clear.
      if (!minimap || minimap.offsetWidth === 0) return;
      const canvasBox = canvas.getBoundingClientRect();
      const box = overlay.getBoundingClientRect();
      const left = box.left - canvasBox.left;
      const shift =
        minimap.getBoundingClientRect().right -
        canvasBox.left +
        CANVAS_GUTTER -
        left;
      if (shift <= 0) return;
      if (left + shift + box.width > canvasBox.width - CANVAS_GUTTER) return;
      overlay.style.setProperty("--composer-shift", `${Math.ceil(shift)}px`);
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(canvas);
    observer.observe(overlay);
    const minimap = canvas.querySelector(".react-flow__minimap");
    if (minimap) observer.observe(minimap);
    return () => observer.disconnect();
  }, [ref]);
}
