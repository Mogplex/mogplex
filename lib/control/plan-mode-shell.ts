/**
 * A deliberately small shell tokenizer for Plan mode. It understands plain
 * words, single and double quotes, the separators `&&`, `||`, `|`, `;`, and
 * newlines, and redirections that only discard or merge output. Anything else
 * the shell would interpret (substitution, expansion, grouping, comments,
 * backgrounding, other redirections) makes the whole command unparsable, and
 * an unparsable command is refused.
 */

export type ShellWord = {
  text: string;
  /** True when an unquoted `*`, `?`, or `[` makes the shell expand it. */
  glob: boolean;
};

/** Characters with shell meaning this parser refuses to interpret. */
const REFUSED = new Set(["$", "`", "\\", "(", ")", "{", "}", "!", "#", "<"]);
const GLOB = new Set(["*", "?", "["]);
const DISCARD_REDIRECT = /^>\s*\/dev\/null(?=\s|$|[;&|])/;
const MERGE_REDIRECT = /^>&[12](?=\s|$|[;&|])/;

type Word = { text: string; glob: boolean; quoted: boolean; started: boolean };

function emptyWord(): Word {
  return { text: "", glob: false, quoted: false, started: false };
}

/** Length of a harmless redirection starting at `index`, or 0. */
function harmlessRedirect(command: string, index: number) {
  const rest = command.slice(index);
  const match = DISCARD_REDIRECT.exec(rest) ?? MERGE_REDIRECT.exec(rest);
  return match ? match[0].length : 0;
}

/** Split a command into segments of words; null when it cannot be parsed. */
export function tokenizeShell(command: string): ShellWord[][] | null {
  const segments: ShellWord[][] = [[]];
  let word = emptyWord();
  const finishWord = () => {
    if (word.started)
      segments.at(-1)?.push({ text: word.text, glob: word.glob });
    word = emptyWord();
  };
  const separate = () => {
    finishWord();
    segments.push([]);
  };

  let index = -1;
  while (index + 1 < command.length) {
    index += 1;
    const char = command[index] ?? "";
    if (char === "'" || char === '"') {
      const end = command.indexOf(char, index + 1);
      if (end === -1) return null;
      const inner = command.slice(index + 1, end);
      if (char === '"' && /[$`\\!]/.test(inner)) return null;
      word.text += inner;
      word.quoted = true;
      word.started = true;
      index = end;
      continue;
    }
    if (char === " " || char === "\t") {
      finishWord();
      continue;
    }
    if (char === "\n" || char === ";") {
      separate();
      continue;
    }
    if (char === "|") {
      if (command[index + 1] === "|") index += 1;
      separate();
      continue;
    }
    if (char === "&") {
      if (command[index + 1] === "&") {
        index += 1;
        separate();
        continue;
      }
      // `&>/dev/null` discards both streams; a lone `&` backgrounds.
      const length = harmlessRedirect(command, index + 1);
      if (!length || word.started) return null;
      index += length;
      continue;
    }
    if (char === ">") {
      const length = harmlessRedirect(command, index);
      if (!length) return null;
      // `2>` or `1>`: the digit names a stream, not an argument.
      if (word.started) {
        if (word.quoted || !/^[12]$/.test(word.text)) return null;
        word = emptyWord();
      }
      index += length - 1;
      continue;
    }
    if (REFUSED.has(char)) return null;
    if (GLOB.has(char)) word.glob = true;
    word.text += char;
    word.started = true;
  }
  finishWord();
  if (segments.some((segment) => segment.length === 0)) return null;
  return segments;
}
