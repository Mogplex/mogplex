/**
 * Shell script for reverting one hunk in a sandbox checkout. The route
 * re-reads the file's diff with `buildFileDiffScript` (the same pinned git
 * invocation the review view displays), finds the hunk the reviewer saw,
 * and reverse-applies a patch built from that live diff, so a stale view
 * cannot revert lines that have changed since.
 */
import { shellQuote } from "@/lib/sandbox/client-shell";

const REPO_ROOT = 'cd "$(git rev-parse --show-toplevel)"';

/** Reverse-applies a single-file, single-hunk patch to the working tree. */
export function buildHunkRevertScript(patch: string): string {
  return `set -eu
${REPO_ROOT}
printf '%s' ${shellQuote(patch)} | git apply -R --whitespace=nowarn -p1 -`;
}
