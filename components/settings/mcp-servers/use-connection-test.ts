"use client";

import { useEffect, useRef, useState } from "react";
import {
  diagnosticResultSchema,
  type McpDiagnosticResult,
} from "@/lib/mcp-servers/diagnostic-result";
import type { McpServer } from "./types";

/**
 * Runs the saved-server connection test (`POST /api/mcp-servers/:id/test`),
 * which lists tools without running them. Shared by the server card and the
 * edit dialog. A test still in flight is aborted on unmount or when another
 * starts; a result for settings that changed since is reported as an error.
 */
export function useMcpConnectionTest(
  server: Pick<McpServer, "id" | "updatedAt"> | null,
  onResult: (result: McpDiagnosticResult) => void
) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<McpDiagnosticResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const activeTest = useRef<AbortController | null>(null);
  useEffect(() => () => activeTest.current?.abort(), []);

  async function run() {
    if (!server) return;
    activeTest.current?.abort();
    const controller = new AbortController();
    activeTest.current = controller;
    setTesting(true);
    setResult(null);
    setError(null);
    try {
      const response = await fetch(`/api/mcp-servers/${server.id}/test`, {
        method: "POST",
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setError(
          response.status === 401
            ? "Sign in again to test this connection."
            : response.status === 404
              ? "This server no longer exists. Refresh the page."
              : "The test could not complete. Try again."
        );
        return;
      }
      const data = diagnosticResultSchema.parse(await response.json());
      if (controller.signal.aborted) return;
      if (data.serverUpdatedAt && data.serverUpdatedAt !== server.updatedAt) {
        setError(
          "The saved settings changed. Refresh the page, then test again."
        );
        return;
      }
      setResult(data);
      onResult(data);
    } catch {
      if (!controller.signal.aborted)
        setError(
          "The test could not complete. Check your connection and try again."
        );
    } finally {
      if (!controller.signal.aborted) setTesting(false);
    }
  }

  function reset() {
    activeTest.current?.abort();
    setTesting(false);
    setResult(null);
    setError(null);
  }

  return { testing, result, error, run, reset };
}
