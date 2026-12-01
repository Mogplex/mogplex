import { redactSecretsInText } from "@/lib/ai-telemetry";
import type { VerificationEvent } from "@/lib/control/types";
import { repositoryVerificationSummarySchema } from "@/lib/agents/orchestrator/checks/receipt";
import { sanitizeAgentUserFacingError } from "@/lib/agents/user-facing-output";
import {
  isCheckKind,
  OPERATOR_CHECK_LABELS,
  operatorCommandStatus,
  readOperatorCommand,
} from "@/lib/control/operator-commands";

export function verificationEvent(metadata: unknown): VerificationEvent | null {
  if (!metadata || typeof metadata !== "object") return null;
  const parsed = repositoryVerificationSummarySchema.safeParse(
    (metadata as Record<string, unknown>).repository_verification
  );
  if (!parsed.success) return null;
  const verification = parsed.data;
  if (verification.error)
    verification.error = sanitizeAgentUserFacingError(verification.error);
  verification.verified &&=
    !verification.required &&
    !verification.error &&
    verification.checks.every(
      (check) => check.status === "passed" && check.exitCode === 0
    );
  verification.checks = verification.checks.map((check) => ({
    ...check,
    reason: check.reason ? redactSecretsInText(check.reason) : undefined,
    stdout: check.stdout ? redactSecretsInText(check.stdout) : undefined,
    stderr: check.stderr ? redactSecretsInText(check.stderr) : undefined,
  }));
  const body = verification.verified
    ? "Workspace checks passed"
    : verification.checks.some((check) => check.status === "failed")
      ? "Workspace checks need attention"
      : verification.error
        ? "Workspace verification unconfirmed"
        : verification.checks.some((check) => check.status === "skipped")
          ? "Workspace checks limited by request"
          : verification.required
            ? "Workspace checks pending"
            : "Workspace checks unavailable";
  return {
    kind: "verification",
    label: "CHECKS",
    time: "now",
    body,
    verification,
  };
}

const OPERATOR_STATUS = {
  passed: { check: "passed", body: "passed" },
  failed: { check: "failed", body: "failed" },
  unconfirmed: { check: "blocked", body: "result unconfirmed" },
} as const;

/** A check the operator ran from the header, as a one-row verification card. */
export function operatorCheckEvent(
  metadata: unknown
): VerificationEvent | null {
  const record = readOperatorCommand(metadata);
  if (!record || !isCheckKind(record.kind)) return null;
  const status = OPERATOR_STATUS[operatorCommandStatus(record)];
  const reason = record.error
    ? sanitizeAgentUserFacingError(redactSecretsInText(record.error))
    : undefined;
  return {
    kind: "verification",
    label: "CHECKS",
    time: "now",
    body: `${OPERATOR_CHECK_LABELS[record.kind]} ${status.body} · run by you`,
    verification: {
      version: 1,
      changed: false,
      required: false,
      verified: status.check === "passed",
      error: null,
      checks: [
        {
          kind: record.kind,
          command: redactSecretsInText(record.command),
          status: status.check,
          exitCode: record.exitCode,
          stdout: record.stdout
            ? redactSecretsInText(record.stdout)
            : undefined,
          stderr: record.stderr
            ? redactSecretsInText(record.stderr)
            : undefined,
          reason,
        },
      ],
    },
  };
}

/** Timeline events for an operator command message: its check card, if any. */
export function operatorCheckEvents(message: {
  id: string;
  metadata?: unknown;
}): VerificationEvent[] {
  const event = operatorCheckEvent(message.metadata);
  return event
    ? [
        {
          ...event,
          id: JSON.stringify([message.id, "operator-check"]),
          messageId: message.id,
        },
      ]
    : [];
}
