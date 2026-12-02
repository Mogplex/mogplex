import { Client } from "pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { startDisconnectServer } from "@/tests/support/pg-disconnect-server";
import { createBillingAccountEventListenerFactory } from "./account-event-listener";

let server: Awaited<ReturnType<typeof startDisconnectServer>>;
const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);

beforeAll(async () => {
  server = await startDisconnectServer();
});

afterAll(async () => {
  await server.close();
  warning.mockRestore();
});

// MOGPLEX-1Z: a pg connection Neon drops emits "error". The shared LISTEN
// client had no listener, so the drop crashed the function and the dead
// client stayed cached for every later billing stream.
it("should survive a dropped LISTEN connection shared by two streams and reconnect the next", async () => {
  const clients: Client[] = [];
  const reports: number[] = [];
  const createListener = createBillingAccountEventListenerFactory({
    createClient: () => {
      const client = new Client({ connectionString: server.url });
      clients.push(client);
      return client;
    },
    reportConnectionDrop: async (_error, openStreams) => {
      reports.push(openStreams);
    },
  });
  const first = await createListener();
  const second = await createListener();
  const errors: string[] = [];
  first.onError((error) => errors.push(`first: ${error.message}`));
  second.onError((error) => errors.push(`second: ${error.message}`));
  expect(clients).toHaveLength(1);
  const connectionsBefore = server.connections;

  // events.once would reject on the "error" the drop emits first.
  const ended = new Promise<void>((resolve) => {
    clients[0].on("end", () => resolve());
  });
  server.disconnect();
  await ended;

  // Both streams are told once, and the drop is reported once.
  expect(errors).toEqual([
    "first: Connection terminated unexpectedly",
    "second: Connection terminated unexpectedly",
  ]);
  expect(reports).toEqual([2]);
  expect(warning).toHaveBeenCalledWith(
    "[billing/events] LISTEN connection failed",
    expect.objectContaining({ message: expect.any(String) })
  );

  // The next stream gets a fresh connection.
  const third = await createListener();
  expect(clients).toHaveLength(2);
  expect(server.connections).toBe(connectionsBefore + 1);

  // Late ends of the dropped leases must not tear down the replacement.
  let replacementOpen = true;
  const replacementEnded = new Promise<void>((resolve) => {
    clients[1].on("end", () => {
      replacementOpen = false;
      resolve();
    });
  });
  await first.end();
  await second.end();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(replacementOpen).toBe(true);

  await third.end();
  await replacementEnded;
});
