import { useEffect, type RefObject } from "react";
import { shouldIgnoreCanvasShortcut } from "@/lib/flows/canvas-shortcuts";
import type { Flow } from "@/lib/types";
import { isMacPrimaryModifier } from "./canvas-utils";
import type { FlowContextMenuState, FlowTab } from "./types";

export type FlowKeyboardEffectsDeps = {
  // Flow state
  selectedFlow: Flow | undefined;
  selectedRunId: string | null;
  // A replayed run's draft is read-only: Save is the one shortcut left (none
  // at all while the run details dialog is open, see selectedRunId).
  readOnly?: boolean;
  activeFlowTab: FlowTab;
  // Context menu state
  contextMenu: FlowContextMenuState | null;
  closeContextMenu: () => void;
  contextMenuRef: RefObject<HTMLDivElement | null>;
  // Canvas ref
  canvasRef: RefObject<HTMLDivElement | null>;
  // Handlers from save/publish
  persistFlow: () => Promise<boolean>;
  undoDraft: () => void;
  redoDraft: () => void;
  // Handlers from draft mutations
  duplicateSelectedCanvasItems: () => boolean;
  copySelectedCanvasItems: () => boolean;
  cutSelectedCanvasItems: () => boolean;
  pasteCanvasItems: () => boolean;
  selectAllCanvasAgents: () => boolean;
  clearCanvasSelection: () => boolean;
  deleteSelectedCanvasItems: () => boolean;
  // Graph editing from the keyboard
  selectedNodeId?: string | null;
  openAppendMenuForSelection?: (selectedNodeId: string | null) => boolean;
  nudgeCanvasSelection?: (delta: { x: number; y: number }) => boolean;
};

/** Arrow-key nudge distances, in canvas pixels; Shift moves further. */
const NUDGE_STEP = 10;
const NUDGE_STEP_LARGE = 50;
const ARROW_DELTAS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/**
 * Keyboard shortcut and context menu dismiss effects for the flow canvas.
 * Tab opens the node picker after the selected node, arrows nudge the
 * selection, Delete removes it and reconnects the path around it.
 */
export function useFlowKeyboardEffects(deps: FlowKeyboardEffectsDeps): void {
  const {
    selectedNodeId = null,
    openAppendMenuForSelection,
    nudgeCanvasSelection,
    selectedFlow,
    selectedRunId,
    readOnly = false,
    activeFlowTab,
    contextMenu,
    closeContextMenu,
    contextMenuRef,
    canvasRef,
    persistFlow,
    undoDraft,
    redoDraft,
    duplicateSelectedCanvasItems,
    copySelectedCanvasItems,
    cutSelectedCanvasItems,
    pasteCanvasItems,
    selectAllCanvasAgents,
    clearCanvasSelection,
    deleteSelectedCanvasItems,
  } = deps;

  // Main keyboard shortcut effect
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!selectedFlow) return;
      if (selectedRunId) return;

      const isMac = isMacPrimaryModifier();
      const hasPrimaryModifier = isMac ? event.metaKey : event.ctrlKey;
      const key = event.key.toLowerCase();

      if (hasPrimaryModifier && key === "s") {
        event.preventDefault();
        void persistFlow();
        return;
      }
      if (readOnly) return;

      // No menu action leaves this state set while another keyboard-owned surface is open.
      if (contextMenu && event.key === "Escape") {
        closeContextMenu();
        return;
      }

      const activeElement = document.activeElement;
      const eventElement =
        event.target instanceof Element ? event.target : null;
      if (shouldIgnoreCanvasShortcut(activeElement, eventElement, document)) {
        return;
      }

      if (contextMenu) {
        // Destructive canvas shortcuts dismiss the menu without reaching the
        // current selection. Editable fields retain their native behavior via
        // the guard above.
        if (event.key === "Delete" || event.key === "Backspace") {
          event.preventDefault();
          closeContextMenu();
        }
        return;
      }

      if (hasPrimaryModifier && !event.shiftKey && key === "z") {
        event.preventDefault();
        undoDraft();
        return;
      }

      if (
        (hasPrimaryModifier && event.shiftKey && key === "z") ||
        (!isMac && event.ctrlKey && !event.shiftKey && key === "y")
      ) {
        event.preventDefault();
        redoDraft();
        return;
      }

      if (hasPrimaryModifier && key === "d") {
        event.preventDefault();
        duplicateSelectedCanvasItems();
        return;
      }

      const canvasOwnsFocus =
        activeFlowTab === "editor" &&
        Boolean(activeElement && canvasRef.current?.contains(activeElement));
      const documentSelectionIsActive =
        window.getSelection()?.isCollapsed === false;

      if (hasPrimaryModifier && key === "c") {
        if (
          canvasOwnsFocus &&
          !documentSelectionIsActive &&
          copySelectedCanvasItems()
        ) {
          event.preventDefault();
        }
        return;
      }

      if (hasPrimaryModifier && key === "x") {
        if (
          canvasOwnsFocus &&
          !documentSelectionIsActive &&
          cutSelectedCanvasItems()
        ) {
          event.preventDefault();
        }
        return;
      }

      if (hasPrimaryModifier && key === "v") {
        if (canvasOwnsFocus && pasteCanvasItems()) {
          event.preventDefault();
        }
        return;
      }

      if (hasPrimaryModifier && key === "a") {
        event.preventDefault();
        selectAllCanvasAgents();
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        clearCanvasSelection();
        return;
      }

      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        deleteSelectedCanvasItems();
        return;
      }

      // Tab and arrows only belong to the canvas while it has focus; anywhere
      // else they keep moving focus and scrolling.
      if (!canvasOwnsFocus || hasPrimaryModifier || event.altKey) return;

      if (event.key === "Tab" && !event.shiftKey) {
        if (openAppendMenuForSelection?.(selectedNodeId)) {
          event.preventDefault();
        }
        return;
      }

      const direction = ARROW_DELTAS[event.key];
      // React Flow nudges a focused node itself and marks the event handled.
      if (direction && !event.defaultPrevented) {
        const step = event.shiftKey ? NUDGE_STEP_LARGE : NUDGE_STEP;
        if (
          nudgeCanvasSelection?.({
            x: direction.x * step,
            y: direction.y * step,
          })
        ) {
          event.preventDefault();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    clearCanvasSelection,
    closeContextMenu,
    contextMenu,
    activeFlowTab,
    copySelectedCanvasItems,
    cutSelectedCanvasItems,
    deleteSelectedCanvasItems,
    duplicateSelectedCanvasItems,
    pasteCanvasItems,
    persistFlow,
    redoDraft,
    selectAllCanvasAgents,
    selectedFlow,
    selectedRunId,
    readOnly,
    undoDraft,
    canvasRef,
    selectedNodeId,
    openAppendMenuForSelection,
    nudgeCanvasSelection,
  ]);

  // Context menu dismiss on outside interaction
  useEffect(() => {
    if (!contextMenu) return;

    const handlePointerDown = (event: MouseEvent | PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (!target) return;
      if (contextMenuRef.current?.contains(target)) return;
      closeContextMenu();
    };

    const handleWindowContextMenu = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target instanceof Node ? event.target : null;
      if (!target) return;
      if (contextMenuRef.current?.contains(target)) return;
      closeContextMenu();
    };

    const handleWindowChange = () => {
      closeContextMenu();
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("contextmenu", handleWindowContextMenu);
    // Dismissing the context menu on any window resize/scroll is inherently a
    // window-event concern; observers watch specific elements and don't apply.
    // eslint-disable-next-line github/prefer-observers
    window.addEventListener("resize", handleWindowChange);
    // eslint-disable-next-line github/prefer-observers
    window.addEventListener("scroll", handleWindowChange, true);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("contextmenu", handleWindowContextMenu);
      window.removeEventListener("resize", handleWindowChange);
      window.removeEventListener("scroll", handleWindowChange, true);
    };
  }, [closeContextMenu, contextMenu, contextMenuRef]);
}
