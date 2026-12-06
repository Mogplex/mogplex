import { projectHelperText } from "@/lib/control/project-helper";

/** The project row's helper: `main · last session 12m ago`. */
export function ProjectHelper({ branch, lastSessionAt }: { branch?: string | null; lastSessionAt?: string }) {
  const text = projectHelperText(branch ?? null, lastSessionAt ?? null);
  return text ? <span className="control-new-helper">{text}</span> : null;
}
