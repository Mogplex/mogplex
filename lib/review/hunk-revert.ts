/**
 * Shell scripts for reverting one hunk in a sandbox checkout. The route
 * re-reads the file's diff, finds the hunk the reviewer saw, and reverse-
 * applies a patch built from that live diff, so a stale view cannot
 * revert lines that have changed since.
 */
import { shellQuote } from "@/lib/sandbox/client-shell";
import { isSafeRepoPath } from "@/lib/sandbox/changes";

const REPO_ROOT = 'cd "$(git rev-parse --show-toplevel)"';

function quotedPath(path: string) {
  if (!isSafeRepoPath(path)) throw new TypeError(`Invalid path: ${path}`);
  return shellQuote(path);
}

/**
 * The tracked file's diff against HEAD with fixed prefixes and no color,
 * whatever the sandbox's git configuration says.
 */
export function buildHunkDiffScript(path: string): string {
  return `set -eu
${REPO_ROOT}
export GIT_LITERAL_PATHSPECS=1
git -c core.quotePath=true diff --no-color --no-ext-diff --src-prefix=a/ --dst-prefix=b/ HEAD -- ${quotedPath(path)}`;
}

/** Reverse-applies a single-file, single-hunk patch to the working tree. */
export function buildHunkRevertScript(patch: string): string {
  return `set -eu
${REPO_ROOT}
printf '%s' ${shellQuote(patch)} | git apply -R --whitespace=nowarn -p1 -`;
}
