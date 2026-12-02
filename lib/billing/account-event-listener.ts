import type { Client as PgClient, Notification } from "pg";
import { reportBillingError } from "@/lib/billing/report-billing-error";
import { getRuntimeUnpooledDatabaseUrl } from "@/lib/db/connection-urls";

export type BillingAccountEventNotification = {
  accountId: string;
  sequence: string;
};

export type BillingAccountEventListener = {
  onNotification: (
    handler: (payload: BillingAccountEventNotification) => void
  ) => void;
  /** Called once if the shared connection drops; the stream should close. */
  onError: (handler: (error: Error) => void) => void;
  end: () => Promise<void>;
};

type BillingAccountEventClient = Pick<
  PgClient,
  "connect" | "query" | "on" | "off" | "end"
>;

type BillingAccountEventListenerFactoryDeps = {
  createClient: () =>
    | BillingAccountEventClient
    | Promise<BillingAccountEventClient>;
  reportConnectionDrop: (error: Error, openStreams: number) => Promise<void>;
};

// One report per dropped connection, however many streams shared it.
function defaultReportConnectionDrop(error: Error, openStreams: number) {
  return reportBillingError("capacity_events_stream", error, {
    reason: "listen_connection_dropped",
    openStreams,
  });
}

async function defaultCreateClient(): Promise<BillingAccountEventClient> {
  const { Client } = await import("pg");
  return new Client({
    connectionString: getRuntimeUnpooledDatabaseUrl(),
  });
}

function parseNotification(
  message: Notification
): BillingAccountEventNotification | null {
  if (
    message.channel !== "mogplex_billing_account_events" ||
    !message.payload
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      message.payload
    ) as Partial<BillingAccountEventNotification>;
    if (
      typeof parsed.accountId === "string" &&
      typeof parsed.sequence === "string" &&
      /^\d+$/.test(parsed.sequence)
    ) {
      return {
        accountId: parsed.accountId,
        sequence: parsed.sequence,
      };
    }
  } catch {
    // A malformed notification is ignored. Durable rows are replayed after
    // the next valid account notification or EventSource reconnect.
  }
  return null;
}

async function endQuietly(client: BillingAccountEventClient) {
  try {
    await client.end();
  } catch {
    // The connection is already gone.
  }
}

/**
 * Share one unpooled LISTEN connection across every billing event stream in a
 * Node runtime. The lifecycle chain serializes acquisition and release without
 * timers, so a connection cannot close while another stream acquires it.
 */
export function createBillingAccountEventListenerFactory(
  overrides: Partial<BillingAccountEventListenerFactoryDeps> = {}
): () => Promise<BillingAccountEventListener> {
  const deps: BillingAccountEventListenerFactoryDeps = {
    createClient: defaultCreateClient,
    reportConnectionDrop: defaultReportConnectionDrop,
    ...overrides,
  };
  const subscribers = new Set<
    (payload: BillingAccountEventNotification) => void
  >();
  // Each open stream's error handler, keyed to the client its lease holds.
  const errorSubscribers = new Map<
    (error: Error) => void,
    BillingAccountEventClient
  >();
  let client: BillingAccountEventClient | undefined;
  let clientNotificationHandler: ((message: Notification) => void) | undefined;
  let clientErrorHandler: ((error: Error) => void) | undefined;
  let referenceCount = 0;
  let lifecycle: Promise<void> = Promise.resolve();

  const withinLifecycle = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = lifecycle.then(operation);
    lifecycle = result.then(() => undefined).catch(() => undefined);
    return result;
  };

  const acquire = () =>
    withinLifecycle(async () => {
      if (!client) {
        const candidate = await deps.createClient();
        const notificationHandler = (message: Notification) => {
          const payload = parseNotification(message);
          if (!payload) return;
          for (const subscriber of subscribers) subscriber(payload);
        };
        // A dropped connection emits "error"; without a listener it crashes
        // the process. Forget the dead client so the next stream reconnects,
        // report the drop once, and tell the open streams so they close. The
        // browser opens a new stream on its next focus, online or visibility
        // event and replays the durable rows it missed from its cursor.
        const errorHandler = (error: Error) => {
          console.warn("[billing/events] LISTEN connection failed", {
            name: error.name,
            message: error.message,
          });
          if (client !== candidate) return;
          client = undefined;
          clientNotificationHandler = undefined;
          clientErrorHandler = undefined;
          referenceCount = 0;
          candidate.off("notification", notificationHandler);
          // pg has already closed the socket; end() only settles its state.
          void endQuietly(candidate);
          const affected = [...errorSubscribers].filter(
            ([, owner]) => owner === candidate
          );
          void deps.reportConnectionDrop(error, affected.length);
          for (const [handler] of affected) {
            errorSubscribers.delete(handler);
            handler(error);
          }
        };
        candidate.on("error", errorHandler);
        try {
          await candidate.connect();
          await candidate.query("LISTEN mogplex_billing_account_events");
          candidate.on("notification", notificationHandler);
        } catch (error) {
          try {
            await candidate.end();
          } catch {
            // The failed connection is already being discarded.
          }
          candidate.off("error", errorHandler);
          throw error;
        }
        client = candidate;
        clientNotificationHandler = notificationHandler;
        clientErrorHandler = errorHandler;
      }
      referenceCount += 1;
      return client;
    });

  const release = (activeClient: BillingAccountEventClient) =>
    withinLifecycle(async () => {
      if (client !== activeClient || referenceCount === 0) return;
      referenceCount -= 1;
      if (referenceCount > 0) return;
      const endingClient = client;
      const notificationHandler = clientNotificationHandler;
      const errorHandler = clientErrorHandler;
      client = undefined;
      clientNotificationHandler = undefined;
      clientErrorHandler = undefined;
      if (notificationHandler) {
        endingClient.off("notification", notificationHandler);
      }
      await endingClient.end();
      // Keep the error listener until the socket is closed.
      if (errorHandler) endingClient.off("error", errorHandler);
    });

  return async () => {
    const activeClient = await acquire();
    let subscriber:
      | ((payload: BillingAccountEventNotification) => void)
      | undefined;
    let errorSubscriber: ((error: Error) => void) | undefined;
    let ended = false;

    return {
      onNotification: (handler) => {
        if (ended) return;
        if (subscriber) subscribers.delete(subscriber);
        subscriber = handler;
        subscribers.add(subscriber);
      },
      onError: (handler) => {
        if (ended) return;
        if (errorSubscriber) errorSubscribers.delete(errorSubscriber);
        errorSubscriber = handler;
        errorSubscribers.set(handler, activeClient);
      },
      end: async () => {
        if (ended) return;
        ended = true;
        if (subscriber) subscribers.delete(subscriber);
        if (errorSubscriber) errorSubscribers.delete(errorSubscriber);
        await release(activeClient);
      },
    };
  };
}

export const createBillingAccountEventListener =
  createBillingAccountEventListenerFactory();
