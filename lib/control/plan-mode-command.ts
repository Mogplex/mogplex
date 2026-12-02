import { tokenizeShell, type ShellWord } from "./plan-mode-shell";

/**
 * Plan mode lets the agent inspect the repository with shell commands but
 * never change it or start other programs. It fails closed: a command passes
 * only when it parses, every program in it is listed below, and every flag it
 * uses is on that program's list. Many read-only tools also have flags that
 * write files or run commands (`uniq IN OUT`, `rg --pre`, `sort
 * --compress-program`, `git grep -O`), so flags are allowlisted, never
 * blocklisted. Keep the lists small: Plan mode only needs to read.
 */

type Grammar = {
  /** Single-letter flags without a value; they may be combined (`-la`). */
  short?: string;
  /** Single-letter flags that take a value (`-n 5` or `-n5`). */
  shortValue?: string;
  long?: readonly string[];
  /** Long flags that take a value (`--glob x` or `--glob=x`). */
  longValue?: readonly string[];
  /** Accept `-5` as a count, as head, tail, and git log do. */
  numericFlag?: boolean;
  maxPositionals?: number;
};

const PROGRAMS: Record<string, Grammar> = {
  basename: { maxPositionals: 2 },
  cat: { short: "nbs" },
  cd: { maxPositionals: 1 },
  cut: { shortValue: "dfc" },
  diff: { short: "urqN" },
  dirname: {},
  du: { short: "shc", shortValue: "d" },
  echo: { short: "n" },
  file: {},
  grep: {
    short: "rRnilLcvwxoEFhHsq",
    shortValue: "eABCm",
    longValue: ["include", "exclude", "exclude-dir"],
  },
  head: { shortValue: "nc", numericFlag: true },
  ls: { short: "alhRA1dtrSF" },
  nl: {},
  pwd: { maxPositionals: 0 },
  readlink: { short: "f" },
  realpath: {},
  rg: {
    short: "nilwFSucvL",
    shortValue: "gtTABCem",
    long: ["files", "hidden", "no-ignore", "count", "files-with-matches"],
    longValue: ["glob", "type", "type-not", "max-count"],
  },
  sort: { short: "nruhf", shortValue: "kt" },
  stat: {},
  tail: { shortValue: "nc", numericFlag: true },
  tree: { short: "ad", shortValue: "LI" },
  true: { maxPositionals: 0 },
  uniq: { short: "cdui", maxPositionals: 1 },
  wc: { short: "lwcm" },
  which: {},
};

const GIT_COMMANDS: Record<string, Grammar> = {
  blame: { short: "w", shortValue: "L" },
  branch: {
    short: "arv",
    long: ["all", "list", "remotes", "show-current"],
    maxPositionals: 0,
  },
  diff: {
    long: [
      "stat",
      "name-only",
      "name-status",
      "cached",
      "staged",
      "shortstat",
      "numstat",
      "no-color",
    ],
    shortValue: "U",
  },
  grep: { short: "nilwEFc", shortValue: "e", long: ["cached"] },
  log: {
    short: "p",
    shortValue: "n",
    numericFlag: true,
    long: [
      "oneline",
      "stat",
      "name-only",
      "name-status",
      "graph",
      "decorate",
      "all",
      "follow",
      "no-color",
    ],
    longValue: ["format", "pretty", "since", "until", "author", "grep"],
  },
  "ls-files": {
    short: "mocd",
    long: ["others", "modified", "exclude-standard"],
  },
  remote: { short: "v", long: ["verbose"], maxPositionals: 0 },
  "rev-parse": { long: ["abbrev-ref", "short", "show-toplevel"] },
  show: {
    long: ["stat", "name-only", "name-status", "oneline", "no-color"],
    longValue: ["format", "pretty"],
  },
  status: { short: "sb", long: ["short", "branch", "porcelain"] },
};

/** find takes paths, then an expression built only from these primaries. */
const FIND_VALUE = new Set([
  "-name",
  "-iname",
  "-path",
  "-ipath",
  "-type",
  "-maxdepth",
  "-mindepth",
  "-newer",
  "-size",
  "-mtime",
]);
const FIND_BARE = new Set([
  "-not",
  "-o",
  "-a",
  "-or",
  "-and",
  "-print",
  "-empty",
]);

/**
 * A word the shell expands must keep a literal prefix, so the expansion can
 * never produce a flag (a file named `--pre=sh` matched by `*`).
 */
function safePositional(word: ShellWord) {
  if (!word.glob) return true;
  const first = word.text[0] ?? "";
  return first !== "-" && !"*?[".includes(first);
}

function takesValue(word: ShellWord | undefined) {
  return word !== undefined && !word.glob;
}

function shortFlagOk(
  grammar: Grammar,
  letters: string,
  next: ShellWord | undefined
) {
  for (const [position, letter] of [...letters].entries()) {
    if (grammar.short?.includes(letter)) continue;
    if (!grammar.shortValue?.includes(letter))
      return { ok: false, consumed: 0 };
    const attached = letters.slice(position + 1);
    if (attached) return { ok: true, consumed: 0 };
    return { ok: takesValue(next), consumed: 1 };
  }
  return { ok: true, consumed: 0 };
}

/** Check one program's arguments against its grammar. */
function argumentsOk(grammar: Grammar, args: ShellWord[]) {
  let positionals = 0;
  let afterDashes = false;
  for (let index = 0; index < args.length; index += 1) {
    const word = args[index]!;
    const text = word.text;
    const isFlag = !afterDashes && text.startsWith("-") && text !== "-";
    if (!isFlag) {
      if (!safePositional(word)) return false;
      positionals += 1;
      continue;
    }
    if (word.glob) return false;
    if (text === "--") {
      afterDashes = true;
      continue;
    }
    if (text.startsWith("--")) {
      const [name = "", ...value] = text.slice(2).split("=");
      if (grammar.long?.includes(name) && value.length === 0) continue;
      if (!grammar.longValue?.includes(name)) return false;
      if (value.length > 0) continue;
      if (!takesValue(args[index + 1])) return false;
      index += 1;
      continue;
    }
    if (grammar.numericFlag && /^-\d+$/.test(text)) continue;
    const result = shortFlagOk(grammar, text.slice(1), args[index + 1]);
    if (!result.ok) return false;
    index += result.consumed;
  }
  return positionals <= (grammar.maxPositionals ?? Number.POSITIVE_INFINITY);
}

function findOk(args: ShellWord[]) {
  let index = 0;
  while (index < args.length && !args[index]!.text.startsWith("-")) {
    if (!safePositional(args[index]!)) return false;
    index += 1;
  }
  for (; index < args.length; index += 1) {
    const text = args[index]!.text;
    if (FIND_BARE.has(text)) continue;
    if (!FIND_VALUE.has(text) || !takesValue(args[index + 1])) return false;
    index += 1;
  }
  return true;
}

function gitOk(args: ShellWord[]) {
  // Global options such as -c, -C, --git-dir, or --exec-path are refused.
  const rest = args[0]?.text === "--no-pager" ? args.slice(1) : args;
  const [subcommand, ...subArgs] = rest;
  const grammar =
    subcommand && Object.hasOwn(GIT_COMMANDS, subcommand.text)
      ? GIT_COMMANDS[subcommand.text]
      : undefined;
  return Boolean(grammar && argumentsOk(grammar, subArgs));
}

function segmentOk([program, ...args]: ShellWord[]) {
  if (!program || program.glob) return false;
  if (program.text === "find") return findOk(args);
  if (program.text === "git") return gitOk(args);
  const grammar = Object.hasOwn(PROGRAMS, program.text)
    ? PROGRAMS[program.text]
    : undefined;
  return Boolean(grammar && argumentsOk(grammar, args));
}

export function isPlanModeReadOnlyCommand(command: unknown) {
  if (typeof command !== "string" || !command.trim()) return false;
  const segments = tokenizeShell(command);
  return segments?.every(segmentOk) ?? false;
}
