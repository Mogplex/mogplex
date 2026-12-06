import type { ConnectionHealthStatus } from "@/lib/connections/health-status";
import type { Connection } from "@/lib/types";

export {
  CONNECTION_HEALTH_STATUSES,
  type ConnectionHealthStatus,
} from "@/lib/connections/health-status";

export type ConnectionTestResult = {
  healthy: boolean;
  status: ConnectionHealthStatus;
  summary: string;
  testedAt: string;
  error?: string;
  toolCount?: number;
  httpStatus?: number;
};

export function getConnectionStatusLabel(status: ConnectionHealthStatus) {
  switch (status) {
    case "unknown":
      return "Never tested";
    case "testing":
      return "Testing";
    case "healthy":
      return "Healthy";
    case "auth_failed":
      return "Auth failed";
    case "unreachable":
      return "Unreachable";
    case "misconfigured":
      return "Needs setup";
    case "error":
    default:
      return "Error";
  }
}

export function getConnectionStatusTone(status: ConnectionHealthStatus) {
  switch (status) {
    case "healthy":
      return "text-green-500";
    case "auth_failed":
    case "misconfigured":
      return "text-amber-400";
    case "unreachable":
    case "error":
      return "text-red-500";
    case "testing":
      return "text-accent-blue";
    case "unknown":
    default:
      return "text-muted-foreground";
  }
}

function containsOneOf(value: string, patterns: string[]) {
  return patterns.some((pattern) => value.includes(pattern));
}

export function classifyConnectionError(
  error: unknown
): ConnectionHealthStatus {
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();

  if (
    containsOneOf(message, [
      "invalid url",
      "missing",
      "no credentials",
      "required",
      "configured for oauth",
      "credentials format",
      "client secret",
      "connection type",
    ])
  ) {
    return "misconfigured";
  }

  if (
    containsOneOf(message, [
      "unauthorized",
      "forbidden",
      "invalid token",
      "access token",
      "refresh token",
      "authentication",
      "401",
      "403",
    ])
  ) {
    return "auth_failed";
  }

  if (
    containsOneOf(message, [
      "timed out",
      "timeout",
      "network error",
      "fetch failed",
      "enotfound",
      "econnrefused",
      "econnreset",
      "socket hang up",
    ])
  ) {
    return "unreachable";
  }

  return "error";
}

export const STDIO_HEALTHY_DETAIL =
  "Token verified · tools load in sandboxes and the CLI";

export function getConnectionStatusDetail(
  connection: Pick<
    Connection,
    | "auth_type"
    | "health_status"
    | "last_test_error"
    | "last_test_http_status"
    | "last_test_tool_count"
    | "oauth_authorized_at"
  > &
    Partial<Pick<Connection, "mcp_transport">>
) {
  if (connection.auth_type === "oauth" && !connection.oauth_authorized_at) {
    return "Connect to authorize this connection";
  }

  if (connection.health_status === "healthy") {
    // A stdio test checks the credential without starting the server, so a
    // tool count only exists when the preset also has an API toolset.
    if (
      connection.mcp_transport === "stdio" &&
      connection.last_test_tool_count == null
    ) {
      return STDIO_HEALTHY_DETAIL;
    }
    return connection.last_test_tool_count == null
      ? "Connection test passed"
      : `${connection.last_test_tool_count} tools detected`;
  }

  if (connection.last_test_error) {
    return connection.last_test_error;
  }

  if (connection.last_test_http_status != null) {
    return `HTTP ${connection.last_test_http_status}`;
  }

  if (connection.health_status === "unknown") {
    return "Run a test to verify this connection";
  }

  return getConnectionStatusLabel(connection.health_status);
}

export function formatConnectionLastTested(value: string | null) {
  if (!value) return "Not tested";
  return `Last tested ${new Date(value).toLocaleString()}`;
}

/**
 * Relative time of the last connection test for the connections table:
 * `Tested just now`, `Tested 5m ago`, `Tested 2h ago`, `Tested yesterday`,
 * `Tested 3d ago`, then the date (`Tested Nov 2`). `Not tested` when none.
 */
export function formatConnectionTestedAgo(
  value: string | null,
  now: Date = new Date()
) {
  if (!value) return "Not tested";
  const tested = new Date(value);
  // A test time slightly ahead of this clock (skew) reads as just now.
  const minutes = Math.max(
    0,
    Math.floor((now.getTime() - tested.getTime()) / 60_000)
  );
  if (minutes < 1) return "Tested just now";
  if (minutes < 60) return `Tested ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Tested ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Tested yesterday";
  if (days < 7) return `Tested ${days}d ago`;
  return `Tested ${tested.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}
