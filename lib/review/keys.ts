/**
 * Keyboard commands inside the review view: j/k move between files, v
 * toggles viewed, ] and [ move between hunks. The view listens on its own
 * container, so these never act outside it or while the reviewer types.
 */
export type ReviewKeyAction =
  | "next-file"
  | "previous-file"
  | "toggle-viewed"
  | "next-hunk"
  | "previous-hunk";

const ACTIONS: Record<string, ReviewKeyAction> = {
  j: "next-file",
  k: "previous-file",
  v: "toggle-viewed",
  "]": "next-hunk",
  "[": "previous-hunk",
};

export type ReviewKeyInput = {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  /** True when focus is in a text field or other editable element. */
  editable: boolean;
};

export function reviewKeyAction(input: ReviewKeyInput): ReviewKeyAction | null {
  if (input.editable || input.altKey || input.ctrlKey || input.metaKey) {
    return null;
  }
  return ACTIONS[input.key] ?? null;
}

/** Steps through `count` items, staying put at either end. */
export function stepIndex(current: number, count: number, delta: 1 | -1) {
  if (count === 0) return -1;
  if (current < 0) return delta === 1 ? 0 : count - 1;
  return Math.min(count - 1, Math.max(0, current + delta));
}
