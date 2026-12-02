import type { Pool } from "pg";

/**
 * Log background connection errors on a pg pool instead of letting them
 * crash the process. Every runtime pg Pool goes through this; `label` keeps
 * each pool's drops attributable in the logs.
 */
export function handleConnectionErrors(target: Pool, label: string): Pool {
  const report = (error: Error) => {
    // pg attaches the client (including credentials) to idle-connection
    // errors, so log only the error's own fields.
    console.warn(`[${label}] Database connection failed`, {
      name: error.name,
      message: error.message,
      code: "code" in error ? error.code : undefined,
    });
  };
  // pg already evicts failed idle clients. Handle their background error so
  // a dropped connection cannot become an uncaught process exception.
  target.on("error", report);
  // pg detaches its idle listener during checkout. Operations such as the
  // reaper hold a client between queries, when disconnects also emit errors.
  target.on("acquire", (client) => {
    client.on("error", report);
  });
  target.on("release", (_error, client) => {
    client.off("error", report);
  });
  return target;
}
