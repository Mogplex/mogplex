const HEADING = /^#{1,6}\s/;
const LIST_MARKER = /^(?:[-*+]|\d+[.)])\s+/;
const QUOTE_MARKER = /^>\s?/;
const LINK = /\[([^\]]*)\]\([^)]*\)/g;
const EMPHASIS = /(\*\*|__|\*|_|`)/g;

function plain(line: string) {
  return line
    .replace(HEADING, "")
    .replace(QUOTE_MARKER, "")
    .replace(LIST_MARKER, "")
    .replace(LINK, "$1")
    .replace(EMPHASIS, "")
    .trim();
}

/**
 * One line of a rule's markdown for the list: the first line of prose under
 * any heading, with markdown markers stripped. Falls back to the first
 * heading when the rule has nothing else.
 */
export function ruleExcerpt(content: string) {
  let heading = "";
  for (const raw of content.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("```")) continue;
    if (HEADING.test(line)) {
      heading ||= plain(line);
      continue;
    }
    const text = plain(line);
    if (text) return text;
  }
  return heading;
}

/** How many agents attach each rule, keyed by rule id. */
export function ruleUsageCounts(agents: { rule_ids?: string[] }[]) {
  const counts = new Map<string, number>();
  for (const agent of agents) {
    for (const id of new Set(agent.rule_ids)) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

/** "used by 4 agents", "used by 1 agent", "not used by any agent". */
export function ruleUsageLabel(count: number) {
  if (count === 0) return "not used by any agent";
  return `used by ${count} agent${count === 1 ? "" : "s"}`;
}
