import { resolveSandboxWorkingDirectory } from "./working-directory";

/**
 * WebSocket URL for a PTY session. The shell starts in the same absolute
 * directory the exec route gives commands (the sandbox launch directory, or a
 * requested path resolved from it), never the bridge's home directory.
 */
export function buildTerminalBridgeUrl(input: {
  httpsUrl: string;
  token: string;
  terminalSessionKey: string;
  requestedCwd?: string;
  rootDirectory?: string | null;
}) {
  const wsUrl = new URL("/session", input.httpsUrl);
  wsUrl.protocol = wsUrl.protocol === "https:" ? "wss:" : "ws:";
  wsUrl.searchParams.set("token", input.token);
  wsUrl.searchParams.set("session", input.terminalSessionKey);
  wsUrl.searchParams.set(
    "cwd",
    resolveSandboxWorkingDirectory(input.requestedCwd, input.rootDirectory)
  );
  return wsUrl.toString();
}
