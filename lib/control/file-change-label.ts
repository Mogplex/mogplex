import type { SandboxChangedFile } from "@/lib/sandbox/changes";

const STATUS_LABEL: Record<SandboxChangedFile["status"], string> = {
  modified: "Modified",
  added: "Added",
  deleted: "Deleted",
  renamed: "Renamed",
  untracked: "New file",
};

/**
 * The editor head's summary of a working-tree change: `Modified · +57 −31`.
 * Counts that are zero are left out; an unchanged file has no summary.
 */
export function describeFileChange(
  file: SandboxChangedFile | undefined
): string | null {
  if (!file) return null;
  const counts = [
    file.additions > 0 ? `+${file.additions}` : null,
    file.deletions > 0 ? `−${file.deletions}` : null,
  ].filter(Boolean);
  return [STATUS_LABEL[file.status], counts.join(" ")]
    .filter(Boolean)
    .join(" · ");
}
