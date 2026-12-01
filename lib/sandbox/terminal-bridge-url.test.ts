import { describe, expect, it } from "vitest";
import { buildTerminalBridgeUrl } from "./terminal-bridge-url";
import { resolveSandboxWorkingDirectory } from "./working-directory";

const base = {
  httpsUrl: "https://bridge.example.test",
  token: "token",
  terminalSessionKey: "control-1",
};
const cwdOf = (url: string) => new URL(url).searchParams.get("cwd");

describe("buildTerminalBridgeUrl", () => {
  it("should open the shell in the repository checkout, not the home directory", () => {
    expect(
      cwdOf(buildTerminalBridgeUrl({ ...base, rootDirectory: null }))
    ).toBe("/vercel/sandbox");
  });

  it("should use the same launch directory the agent's commands run in", () => {
    for (const rootDirectory of [
      null,
      "apps/web",
      "/vercel/sandbox/.worktrees/a",
    ])
      expect(cwdOf(buildTerminalBridgeUrl({ ...base, rootDirectory }))).toBe(
        resolveSandboxWorkingDirectory(undefined, rootDirectory)
      );
    expect(
      cwdOf(buildTerminalBridgeUrl({ ...base, rootDirectory: "apps/web" }))
    ).toBe("/vercel/sandbox/apps/web");
  });

  it("should resolve a requested directory from the launch directory", () => {
    expect(
      cwdOf(
        buildTerminalBridgeUrl({
          ...base,
          rootDirectory: "apps/web",
          requestedCwd: "src",
        })
      )
    ).toBe("/vercel/sandbox/apps/web/src");
    expect(
      buildTerminalBridgeUrl(base).startsWith(
        "wss://bridge.example.test/session?"
      )
    ).toBe(true);
  });
});
