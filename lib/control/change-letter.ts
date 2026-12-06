import type { ChangedFile } from "./changed-files";

/** Git's one-letter status for a changed file: A added, D deleted, M modified. */
export function changeLetter(
  file: Pick<ChangedFile, "patch">
): "A" | "D" | "M" {
  const patch = file.patch ?? "";
  if (/^new file mode|^--- \/dev\/null/m.test(patch)) return "A";
  if (/^deleted file mode|^\+\+\+ \/dev\/null/m.test(patch)) return "D";
  return "M";
}

/** Total additions and deletions across files. */
export function changeTotals(
  files: Pick<ChangedFile, "additions" | "deletions">[]
) {
  let additions = 0;
  let deletions = 0;
  for (const file of files) {
    additions += file.additions;
    deletions += file.deletions;
  }
  return { additions, deletions };
}
