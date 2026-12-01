import { redactSecretsInText } from "@/lib/ai-telemetry";
import type { TimelineEvent } from "@/lib/control/types";

function stringList(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/** A finished project_env_request becomes a "Set variables" card. */
export function envRequestEvent(
  toolName: string,
  state: string,
  output: Record<string, unknown> | null
): TimelineEvent | null {
  if (toolName !== "project_env_request" || state !== "output-available")
    return null;
  if (output?.ok !== true || typeof output.repoId !== "string") return null;
  const names = stringList(output.requested);
  if (names.length === 0) return null;
  const missing = stringList(output.missing);
  // Model-written prose: redact credentials like other model text here.
  const reason =
    typeof output.reason === "string" ? redactSecretsInText(output.reason) : "";
  return {
    kind: "env_request",
    label: "VARIABLES",
    time: "now",
    body:
      reason ||
      (missing.length > 0
        ? "This project needs environment variables only you can set."
        : "These environment variables are already set."),
    repoId: output.repoId,
    names,
    missing,
  };
}
