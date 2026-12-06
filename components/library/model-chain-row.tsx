"use client";

import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Reorder, useDragControls } from "motion/react";
import { Xmark } from "iconoir-react";
import { StatusIcon, type StatusIconState } from "@/components/kit/status-icon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ChainStepState = { icon: StatusIconState | "empty"; text: string };

/** Board grip: two columns of three dots. */
function GripDots() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
      <path d="M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01" />
    </svg>
  );
}

const ROW_CLASS =
  "app-list-row app-list-row--tall gap-2.5 hover:bg-transparent max-lg:gap-2 max-lg:pr-1 max-lg:pl-2";

function StepState({ state }: { state: ChainStepState }) {
  return (
    <span className="ml-auto flex flex-none items-center gap-1.5 text-xs text-[var(--text-3)]">
      {state.icon === "empty" ? (
        <span aria-hidden="true" className="size-3 rounded-full shadow-[inset_0_0_0_1px_var(--text-4)]" />
      ) : (
        <StatusIcon state={state.icon} className="size-3" />
      )}
      <span className="max-lg:sr-only">{state.text}</span>
    </span>
  );
}

function StepLabel({ children }: { children: ReactNode }) {
  return <span className="w-20 flex-none text-xs text-[var(--text-3)] max-lg:w-16">{children}</span>;
}

/**
 * The primary step: an inert grip column (the primary is chosen with its
 * picker, not by dragging), the label, the picker, the state and an empty
 * 28px slot that keeps the state column aligned with the fallbacks.
 */
export function PrimaryChainRow({ picker, state }: { picker: ReactNode; state: ChainStepState }) {
  return (
    <li className={ROW_CLASS}>
      <span className="flex w-4 flex-none text-[var(--text-4)] opacity-40"><GripDots /></span>
      <StepLabel>Primary</StepLabel>
      {picker}
      <StepState state={state} />
      <span aria-hidden="true" className="w-7 flex-none" />
    </li>
  );
}

/**
 * One fallback step. The grip drags it (pointer and touch) and, focused,
 * moves it with ArrowUp / ArrowDown; the X removes it.
 */
export function FallbackChainRow({
  id,
  index,
  count,
  picker,
  state,
  disabled,
  onMove,
  onRemove,
}: {
  id: string;
  index: number;
  count: number;
  picker: ReactNode;
  state: ChainStepState;
  disabled: boolean;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);
  const position = index + 1;
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!direction) return;
    event.preventDefault();
    if (disabled || index + direction < 0 || index + direction >= count) return;
    onMove(direction);
  };
  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    controls.start(event);
  };
  return (
    <Reorder.Item
      value={id}
      as="li"
      dragListener={false}
      dragControls={controls}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => setDragging(false)}
      className={cn(ROW_CLASS, "relative", dragging && "z-10 bg-[var(--float-bg)] shadow-[var(--shadow-float)]")}
      data-testid={`model-chain-fallback-${position}`}
    >
      <button
        type="button"
        aria-label={`Reorder fallback ${position}`}
        aria-describedby="model-chain-reorder-hint"
        disabled={disabled}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        className="flex w-4 flex-none cursor-grab touch-none rounded-sm text-[var(--text-4)] hover:text-[var(--text-2)] focus-visible:outline-2 focus-visible:outline-[var(--ring)] active:cursor-grabbing disabled:cursor-default"
      >
        <GripDots />
      </button>
      <StepLabel>{`Fallback ${position}`}</StepLabel>
      {picker}
      <StepState state={state} />
      <Button type="button" size="icon-sm" variant="ghost" disabled={disabled} aria-label={`Remove fallback ${position}`} onClick={onRemove}>
        <Xmark aria-hidden="true" />
      </Button>
    </Reorder.Item>
  );
}
