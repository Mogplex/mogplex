import { describe, expect, it } from "vitest";
import { isPlanModeReadOnlyCommand } from "./plan-mode-command";

describe("isPlanModeReadOnlyCommand", () => {
  it.each([
    "ls -la",
    "ls lib/control",
    "cat package.json",
    "grep -rn 'plan' lib | head -20",
    "grep -rn --include='*.ts' plan_mission lib",
    "rg plan_mission lib",
    "rg -n -g '*.tsx' 'ModeChip' components",
    "git status",
    "git status --short",
    "git diff --stat main...HEAD",
    "git diff -- lib/control/session-plan.ts",
    "git log --oneline -5",
    "git log -n 3 --format='%h %s'",
    "git show HEAD:package.json",
    "git branch",
    "git branch --show-current",
    "git grep -n plan_mission",
    "git --no-pager log --oneline -3",
    "cd app && ls",
    "find . -name '*.test.ts' -not -path './node_modules/*'",
    "find lib -type f -maxdepth 2",
    "wc -l lib/control/*.ts 2>&1",
    "cat missing.txt 2>/dev/null || true",
    "sort -n -r counts.txt | uniq -c",
    "tail -n 50 server.log",
    "echo done",
  ])("should allow %s", (command) => {
    expect(isPlanModeReadOnlyCommand(command)).toBe(true);
  });

  it.each([
    "",
    "rm -rf lib",
    "echo hi > notes.txt",
    "cat a >> b",
    "sed -i 's/a/b/' file.ts",
    "pnpm install",
    "npm test",
    "git commit -m wip",
    "git push",
    "git checkout -b feat",
    "git branch -D old",
    "git stash",
    "find . -name '*.tmp' -delete",
    "find . -exec rm {} ;",
    "find . -fprint out.txt",
    "ls $(rm -rf /)",
    "ls `touch x`",
    "cat package.json | tee copy.json",
    "ls; touch x",
    "xargs rm < files.txt",
    "sudo ls",
    "env FOO=1 rm x",
    "FOO=1 ls",
    // Value-carrying write and exec surfaces on allowed programs.
    "uniq src.txt out.txt",
    "rg --pre 'sh -c id' pattern .",
    "rg --pre=cat pattern .",
    "rg --pre-glob '*' pattern .",
    "sort --compress-program=sh big.txt",
    "sort -T /tmp big.txt",
    "sort -o sorted.txt big.txt",
    "git grep -Ovim pattern",
    "git grep --open-files-in-pager=vim pattern",
    "git -c core.pager=sh log",
    "git -c alias.x=!sh x",
    "git --git-dir=/tmp/x log",
    "git -C .. status",
    "git log --output=log.txt",
    "git diff --ext-diff",
    "git log --pager=sh",
    // Inherited object keys are not git subcommands.
    "git constructor",
    "git toString foo",
    "git __proto__",
    "tree -o out.txt",
    "tail -f server.log",
    // Shapes the parser does not accept fail closed.
    "grep -r foo *",
    "ls *",
    "grep foo {a,b}",
    "echo $HOME",
    "cat 'unterminated",
    'grep "$(id)" file',
    "ls # rm -rf lib",
    "ls & rm x",
    "ls \\; touch x",
    "ls ;",
    "cat <(id)",
  ])("should refuse %s", (command) => {
    expect(isPlanModeReadOnlyCommand(command)).toBe(false);
  });

  it.each([null, undefined, 42, { command: "ls" }, ["ls"]])(
    "should refuse a non-string command %j",
    (command) => {
      expect(isPlanModeReadOnlyCommand(command)).toBe(false);
    }
  );
});
