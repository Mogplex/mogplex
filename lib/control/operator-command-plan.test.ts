import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildOperatorCheckProbeCommand,
  resolveOperatorChecks,
} from "./operator-command-plan";

const probe = (value: unknown, exitCode: number | null = 0) => ({
  exitCode,
  stdout: `${JSON.stringify(value)}\n`,
});

describe("resolveOperatorChecks", () => {
  it("should use the project's package.json scripts with its package manager", () => {
    const checks = resolveOperatorChecks(
      probe({
        available: true,
        packageManager: "pnpm@10.12.4",
        scripts: { test: "defined", typecheck: "defined", lint: "defined" },
        lockfiles: ["pnpm-lock.yaml"],
      })
    );
    expect(checks).toEqual([
      { kind: "typecheck", command: "CI=1 pnpm run typecheck" },
      { kind: "lint", command: "CI=1 pnpm run lint" },
      {
        kind: "build",
        command: null,
        reason: "No build script in package.json",
      },
      { kind: "test", command: "CI=1 pnpm run test" },
    ]);
  });

  it("should disable every check when there is no package.json", () => {
    const checks = resolveOperatorChecks(
      probe({ available: false, scripts: {}, lockfiles: [] })
    );
    expect(checks.every((check) => check.command === null)).toBe(true);
    expect(checks[0].reason).toBe("No package.json in the project directory");
  });

  it("should report a package.json that does not parse as unreadable, not missing", () => {
    const checks = resolveOperatorChecks(
      probe({ available: true, parsed: false, scripts: {}, lockfiles: [] })
    );
    expect(checks.every((check) => check.command === null)).toBe(true);
    expect(checks[0].reason).toBe("Could not read the project's scripts");
  });

  it("should explain an ambiguous package manager", () => {
    const checks = resolveOperatorChecks(
      probe({
        available: true,
        scripts: { test: "defined" },
        lockfiles: ["pnpm-lock.yaml", "yarn.lock"],
      })
    );
    expect(checks.find((check) => check.kind === "test")).toEqual({
      kind: "test",
      command: null,
      reason: "The project's package manager is ambiguous",
    });
  });

  it("should report unreadable scripts when the probe fails or prints garbage", () => {
    for (const result of [
      { exitCode: 127, stdout: "" },
      { exitCode: 0, stdout: "not json" },
      probe({ available: "yes" }),
    ])
      expect(resolveOperatorChecks(result)[0]).toMatchObject({
        command: null,
        reason: "Could not read the project's scripts",
      });
  });
});

describe("buildOperatorCheckProbeCommand", () => {
  it("should read only script names and lockfiles", () => {
    const command = buildOperatorCheckProbeCommand();
    expect(command.startsWith("node -e '")).toBe(true);
    expect(command).toContain('"defined"');
    expect(command).toContain("pnpm-lock.yaml");
  });

  // Runs the real probe the way the Linux sandbox does: a POSIX shell command
  // line that calls `node` from PATH. Windows has neither /bin/sh nor that
  // quoting, so the test is skipped there.
  it.skipIf(process.platform === "win32")(
    "should tell a missing package.json from a malformed one",
    () => {
      const firstCheck = (manifest?: string) => {
        const dir = mkdtempSync(join(tmpdir(), "operator-probe-"));
        try {
          if (manifest !== undefined)
            writeFileSync(join(dir, "package.json"), manifest);
          const stdout = execFileSync(
            "/bin/sh",
            ["-c", buildOperatorCheckProbeCommand()],
            { cwd: dir, encoding: "utf8" }
          );
          return resolveOperatorChecks({ exitCode: 0, stdout })[0];
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      };
      expect(firstCheck()).toMatchObject({
        reason: "No package.json in the project directory",
      });
      for (const malformed of ["{ not json", "[1, 2]", "null", '"scripts"'])
        expect(firstCheck(malformed)).toMatchObject({
          reason: "Could not read the project's scripts",
        });
      expect(firstCheck('{"scripts":{"typecheck":"tsc"}}')).toEqual({
        kind: "typecheck",
        command: "CI=1 npm run typecheck",
      });
    }
  );
});
