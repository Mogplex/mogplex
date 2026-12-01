/** Longest title the session list shows for a session named after its task. */
export const DERIVED_TITLE_MAX = 60;

/** Titles Mogplex stores when the operator gave no name. */
const PLACEHOLDER_TITLES = new Set([
  "",
  "new session",
  "new mission",
  "new chat",
  "agent task",
]);

// Context lines agents and integrations put before the actual request.
const PREAMBLE_LABEL =
  /^(?:repository|repo|project|workspace|branch|base branch|working directory|cwd|context)\s*:/i;
// "Repository: owner/name (description)." written on the same line as the task.
const INLINE_REPO_PREAMBLE =
  /^(?:repository|repo)\s*:\s*\S+(?:\s*\([^)]*\))?\s*(?:[.,;:]|\s[-–—]\s)?\s*/i;
const TASK_LABEL = /^(?:task|request|goal|prompt|instructions?)\s*:\s*/i;
const MARKDOWN_PREFIX = /^(?:#{1,6}\s+|[-*+]\s+|>\s+|\d+[.)]\s+)/;

function normalize(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Shortest stored title treated as cut from the request. Mogplex cuts at 80
 * (Control) or 160 (runs) characters; shorter prefixes are operator names.
 */
const GENERATED_PREFIX_MIN = 40;

/** Long stored titles that are a prefix of the first request were cut from it. */
function isPromptPrefix(title: string, request: string | null) {
  if (!request) return false;
  const shortTitle = normalize(title)
    .replace(/(?:…|\.\.\.)$/, "")
    .trim();
  return (
    shortTitle.length >= GENERATED_PREFIX_MIN &&
    normalize(request).startsWith(shortTitle)
  );
}

function stripPreamble(text: string): string {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  for (const line of lines) {
    if (!line) continue;
    if (PREAMBLE_LABEL.test(line)) {
      // The repository can share its line with the request itself.
      const rest = line.replace(INLINE_REPO_PREAMBLE, "");
      // A description cut before its closing parenthesis is not the request.
      if (
        rest !== line &&
        rest &&
        !rest.startsWith("(") &&
        !PREAMBLE_LABEL.test(rest)
      ) {
        return stripLabels(rest);
      }
      continue;
    }
    const content = stripLabels(line);
    if (content) return content;
  }
  return "";
}

function stripLabels(line: string) {
  return line.replace(MARKDOWN_PREFIX, "").replace(TASK_LABEL, "").trim();
}

function firstSentence(text: string) {
  const match = /^(.+?[.!?])(?:\s|$)/.exec(text);
  // Keep short abbreviations ("e.g.") from ending the title early.
  return match && match[1].length >= 12 ? match[1] : text;
}

function clip(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const boundary = cut.lastIndexOf(" ");
  return `${(boundary > max / 2 ? cut.slice(0, boundary) : cut).replace(/[\s,.;:–—-]+$/, "")}…`;
}

/**
 * The name shown for a session. An operator-chosen title is kept verbatim.
 * Titles Mogplex stored itself (placeholders, or the first request cut at a
 * fixed length) are replaced by a short summary of the request with its
 * repository preamble and labels removed. Never written back to storage.
 */
export function deriveSessionTitle({
  title,
  request = null,
  max = DERIVED_TITLE_MAX,
}: {
  title: string;
  /** The first request in the session, when the server knows it. */
  request?: string | null;
  max?: number;
}): string {
  const stored = title.trim();
  const placeholder = PLACEHOLDER_TITLES.has(stored.toLowerCase());
  const generated =
    placeholder ||
    isPromptPrefix(stored, request) ||
    PREAMBLE_LABEL.test(stored);
  if (!generated) return stored;
  const summary = firstSentence(
    normalize(stripPreamble(request?.trim() ? request : stored))
  );
  if (summary) return clip(summary, max);
  return placeholder || !stored ? "New session" : clip(stored, max);
}
