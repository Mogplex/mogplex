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
it("should survive a dropped LISTEN connection and reconnect the next stream", async () => {
  const clients: Client[] = [];
  const createListener = createBillingAccountEventListenerFactory({
    createClient: () => {
      const client = new Client({ connectionString: server.url });
      clients.push(client);
      return client;
    },
  });
  const first = await createListener();
  const connectionsBefore = server.connections;

  // events.once would reject on the "error" the drop emits first.
  const ended = new Promise<void>((resolve) => {
    clients[0].on("end", () => resolve());
  });
  server.disconnect();
  await ended;

  const second = await createListener();
  expect(clients).toHaveLength(2);
  expect(server.connections).toBe(connectionsBefore + 1);
  expect(warning).toHaveBeenCalledWith(
    "[billing/events] LISTEN connection failed",
    expect.objectContaining({ message: expect.any(String) })
  );
  await first.end();
  await second.end();
});
