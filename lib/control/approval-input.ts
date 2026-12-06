import { redactSecretsInText } from "@/lib/ai-telemetry";

const MAX_SUMMARY = 240;
const SHELL_SAFE = /^[\w@%+=:,./-]+$/;

/** One argv element as a shell would need it, so the line reads as it runs. */
const quoteArg = (part: string) =>
  SHELL_SAFE.test(part) ? part : `'${part.replaceAll("'", `'\\''`)}'`;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const text = (value: unknown): string | null => {
  if (typeof value === "string") return value.trim() || null;
  if (Array.isArray(value) && value.every((part) => typeof part === "string"))
    return value.map(quoteArg).join(" ").trim() || null;
  return null;
};

// Redact before clipping, as the timeline's command blocks do, so a token
// never shows on the card even when the operator reads the full command.
const clip = (raw: string) => {
  const value = redactSecretsInText(raw);
  return value.length > MAX_SUMMARY
    ? `${value.slice(0, MAX_SUMMARY - 1)}…`
    : value;
};

/**
 * What an approval request would do, in one line, so the operator sees it
 * before approving: the command for a shell tool, the path for a file tool,
 * the URL for a fetch, otherwise the input itself as compact JSON.
 */
export function summarizeApprovalInput(input: unknown): string | null {
  const record = asRecord(input);
  if (!record)
    return typeof input === "string" ? clip(input.trim()) || null : null;
  for (const key of [
    "command",
    "cmd",
    "path",
    "file_path",
    "filePath",
    "url",
  ]) {
    const value = text(record[key]);
    if (value) return clip(value);
  }
  if (Object.keys(record).length === 0) return null;
  try {
    return clip(JSON.stringify(record));
  } catch {
    return null;
  }
}
