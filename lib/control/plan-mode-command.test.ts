import { describe, expect, it } from "vitest";
import { isPlanModeReadOnlyCommand } from "./plan-mode-command";

describe("isPlanModeReadOnlyCommand", () => {
  it.each([
    "ls -la",
    "cat package.json",
    "grep -rn 'plan' lib | head -20",
    "rg plan_mission lib",
    "git status",
    "git diff --stat main...HEAD",
    "git log --oneline -5",
    "git show HEAD:package.json",
    "git branch",
    "git branch --show-current",
    "cd app && ls",
    "find . -name '*.test.ts' -not -path './node_modules/*'",
    "wc -l lib/control/*.ts 2>&1",
    "cat missing.txt 2>/dev/null || true",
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
    "ls $(rm -rf /)",
    "ls `touch x`",
    "cat package.json | tee copy.json",
    "ls; touch x",
    "xargs rm < files.txt",
    "sudo ls",
    "env FOO=1 rm x",
    "FOO=1 ls",
  ])("should refuse %s", (command) => {
    expect(isPlanModeReadOnlyCommand(command)).toBe(false);
  });
});
