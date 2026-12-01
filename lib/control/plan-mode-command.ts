/**
 * Plan mode lets the agent inspect the repository with shell commands but
 * never change it. This is a deliberately small allowlist: a command passes
 * only when every program in it is known to read, and no redirection,
 * substitution, or write flag appears. Anything unrecognised is refused.
 */

const READ_ONLY_PROGRAMS = new Set([
  "basename",
  "cat",
  "cd",
  "cut",
  "df",
  "diff",
  "dirname",
  "du",
  "echo",
  "egrep",
  "fgrep",
  "file",
  "find",
  "git",
  "grep",
  "head",
  "jq",
  "ls",
  "nl",
  "printf",
  "pwd",
  "readlink",
  "realpath",
  "rg",
  "sort",
  "stat",
  "tail",
  "tree",
  "true",
  "uniq",
  "wc",
  "which",
]);

const READ_ONLY_GIT_COMMANDS = new Set([
  "blame",
  "cat-file",
  "describe",
  "diff",
  "grep",
  "log",
  "ls-files",
  "ls-tree",
  "rev-parse",
  "shortlog",
  "show",
  "status",
]);

/** `git branch` and `git remote` only list with these arguments. */
const GIT_LISTING_ARGS: Record<string, ReadonlySet<string>> = {
  branch: new Set([
    "-a",
    "-r",
    "-v",
    "-vv",
    "--all",
    "--list",
    "--remotes",
    "--show-current",
  ]),
  remote: new Set(["-v", "--verbose"]),
};

const FIND_WRITE_ARGS = new Set([
  "-delete",
  "-exec",
  "-execdir",
  "-ok",
  "-okdir",
  "-fls",
  "-fprint",
  "-fprint0",
  "-fprintf",
]);

/** Output redirections that discard or merge output without writing a file. */
const HARMLESS_REDIRECTION = /\s*(?:\d|&)?>\s*\/dev\/null|\s*\d?>&\d/g;
const SUBSTITUTION = /`|\$\(|[<>]\(/;
const SEPARATORS = /&&|\|\||[;|\n]/;
const WORD = /"[^"]*"|'[^']*'|\S+/g;

function writesOutputFile(program: string, args: string[]) {
  if (args.some((arg) => arg.startsWith("--output"))) return true;
  return (program === "sort" || program === "tree") && args.includes("-o");
}

function isReadOnlyGit(args: string[]) {
  const [subcommand, ...rest] = args[0] === "--no-pager" ? args.slice(1) : args;
  if (!subcommand) return false;
  if (READ_ONLY_GIT_COMMANDS.has(subcommand)) return true;
  const listing = GIT_LISTING_ARGS[subcommand];
  return Boolean(listing && rest.every((arg) => listing.has(arg)));
}

function isReadOnlySegment(segment: string) {
  const words = segment.match(WORD) ?? [];
  const [program, ...args] = words;
  if (!program || !READ_ONLY_PROGRAMS.has(program)) return false;
  if (writesOutputFile(program, args)) return false;
  if (program === "find") return !args.some((arg) => FIND_WRITE_ARGS.has(arg));
  if (program === "git") return isReadOnlyGit(args);
  return true;
}

export function isPlanModeReadOnlyCommand(command: string | null | undefined) {
  if (!command?.trim()) return false;
  if (SUBSTITUTION.test(command)) return false;
  const withoutHarmless = command.replace(HARMLESS_REDIRECTION, " ");
  if (/[<>]/.test(withoutHarmless)) return false;
  const segments = withoutHarmless.split(SEPARATORS);
  // A lone `&` left after splitting backgrounds a process.
  if (segments.some((segment) => segment.includes("&"))) return false;
  return segments.every((segment) => isReadOnlySegment(segment.trim()));
}
