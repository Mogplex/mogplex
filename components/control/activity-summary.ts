import type {
  DiffEvent,
  ProgressEvent,
  TimelineEvent,
  ToolEvent,
} from "@/lib/control/types";
import { isShellTool } from "./command-evidence";

export type ActivityKind = "read" | "command" | "edit" | "search" | "other";

export type ActivityMember = {
  event: ToolEvent | ProgressEvent;
  /** Position in the full timeline, which approvals and liveness key on. */
  index: number;
  kind: ActivityKind;
  /** The patch an edit produced, shown inline instead of as its own card. */
  diff?: DiffEvent;
};

export type TimelineItem =
  | { type: "event"; event: TimelineEvent; index: number }
  | { type: "activity"; key: string; members: ActivityMember[] };

const READ_TOOLS = new Set(["read_file", "read_files", "view_file"]);
const EDIT_TOOLS = new Set([
  "write_file",
  "edit_file",
  "create_file",
  "delete_file",
  "apply_patch",
  "multi_edit",
]);
const SEARCH_TOOL = /(?:^|_)(?:search|grep|glob|find)(?:$|_)|^list_files$/;

/** Which summary bucket a tool's work belongs to. */
export function activityKind(toolName: string | undefined): ActivityKind {
  if (!toolName) return "other";
  if (READ_TOOLS.has(toolName)) return "read";
  if (EDIT_TOOLS.has(toolName)) return "edit";
  if (isShellTool(toolName)) return "command";
  if (SEARCH_TOOL.test(toolName)) return "search";
  return "other";
}

function isActivity(event: TimelineEvent): event is ToolEvent | ProgressEvent {
  return event.kind === "tool" || event.kind === "progress";
}

/**
 * Folds each run of consecutive tool and progress events in [start, end)
 * into one activity group. A diff that directly follows a member is the
 * patch that member produced, so it joins the member. Everything else
 * (messages, approvals, failures, variable requests, verification, workers,
 * a diff with no tool before it) stays its own item and ends the run.
 */
export function groupTimelineActivity(
  events: TimelineEvent[],
  start = 0,
  end = events.length
): TimelineItem[] {
  const items: TimelineItem[] = [];
  let group: ActivityMember[] | null = null;
  for (let index = start; index < end; index++) {
    const event = events[index];
    const previous = group?.at(-1);
    if (event.kind === "diff" && previous && !previous.diff) {
      previous.diff = event;
      continue;
    }
    if (!isActivity(event)) {
      group = null;
      items.push({ type: "event", event, index });
      continue;
    }
    const member = { event, index, kind: activityKind(event.toolName) };
    if (group) {
      group.push(member);
      continue;
    }
    group = [member];
    items.push({
      type: "activity",
      key: `activity:${event.id ?? index}`,
      members: group,
    });
  }
  return items;
}

export type ActivityStatus = "running" | "failed" | "unconfirmed" | "done";

export type ActivitySummary = {
  /** e.g. "Read 4 files · Ran 3 commands · Edited 2 files" */
  label: string;
  status: ActivityStatus;
  /** Text that states the status without relying on color. */
  statusText: string;
  running: number;
  failed: number;
  unconfirmed: number;
};

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * The file a member touched: the patch's paths, else the path shown in its
 * details. Details that only name the call's arguments identify nothing.
 */
function memberTarget({ event, diff, index }: ActivityMember) {
  const paths = diff?.files.map((file) => file.path).join("\n");
  if (paths) return paths;
  const details = event.kind === "tool" ? event.details : undefined;
  const invocation =
    !details ||
    details === event.toolName ||
    details.startsWith(`${event.toolName}(`);
  return invocation ? `call:${index}` : details;
}

function distinctCount(members: ActivityMember[]) {
  return new Set(members.map(memberTarget)).size;
}

function summaryLabel(members: ActivityMember[]) {
  const of = (kind: ActivityKind) =>
    members.filter((member) => member.kind === kind);
  const read = of("read");
  const commands = of("command");
  const edits = of("edit");
  const searches = of("search");
  const other = of("other");
  const parts = [
    read.length > 0 && `Read ${plural(distinctCount(read), "file", "files")}`,
    commands.length > 0 &&
      `Ran ${plural(commands.length, "command", "commands")}`,
    edits.length > 0 &&
      `Edited ${plural(distinctCount(edits), "file", "files")}`,
    searches.length > 0 && plural(searches.length, "search", "searches"),
    other.length === 1 && other[0].event.body,
    other.length > 1 && plural(other.length, "other tool", "other tools"),
  ];
  return parts.filter(Boolean).join(" · ");
}

/**
 * The collapsed line for an activity group. A member still marked running
 * is live only when `isLive` says its turn is streaming; otherwise its
 * outcome was never recorded and the group says so.
 */
export function summarizeActivity(
  members: ActivityMember[],
  isLive: (member: ActivityMember) => boolean
): ActivitySummary {
  let running = 0;
  let failed = 0;
  let unconfirmed = 0;
  for (const member of members) {
    const { state } = member.event;
    if (state === "failed") failed++;
    else if (state === "running" && isLive(member)) running++;
    else if (state === "running") unconfirmed++;
  }
  const status: ActivityStatus =
    running > 0
      ? "running"
      : failed > 0
        ? "failed"
        : unconfirmed > 0
          ? "unconfirmed"
          : "done";
  const statusText = {
    running: "Running",
    failed: `${failed} failed`,
    unconfirmed: `${unconfirmed} unconfirmed`,
    done: "Complete",
  }[status];
  return {
    label: summaryLabel(members),
    status,
    statusText,
    running,
    failed,
    unconfirmed,
  };
}
