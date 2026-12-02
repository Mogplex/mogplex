// Its own file: vitest runs each file in a separate forked process, so the
// --expose-gc flag this test sets never reaches another test file.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { afterEach, expect, it, vi } from "vitest";
import { githubRepositoryFiles } from "./repository-files";

afterEach(() => vi.restoreAllMocks());

// MOGPLEX-1J: the cache handed each caller a clone of one fetch Response.
// A clone dropped unread (every 404 probe) left a tee branch behind; once it
// was garbage-collected and the request's timeout signal fired, undici
// rejected with a TimeoutError that nothing handled.
// The timeout only has to fire after the bodies are read and the clones are
// collected, so leave a loaded runner plenty of room.
const PROBE_TIMEOUT_MS = 1000;

it("should leave no unhandled rejection when a probe's timeout fires after a 404", async () => {
  const server = createServer((_request, response) => {
    response.writeHead(404, { "content-type": "application/json" });
    response.end(JSON.stringify({ message: "Not Found" }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const realFetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
    realFetch(
      `http://127.0.0.1:${port}${new URL(String(input)).pathname}`,
      // Keep the request's options but fire the timeout soon after the
      // probes finish. The timer also covers the body read, so leave room
      // for a loaded CI runner.
      { ...init, signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) }
    )
  );
  const rejections: unknown[] = [];
  const onRejection = (reason: unknown) => rejections.push(reason);
  process.on("unhandledRejection", onRejection);
  setFlagsFromString("--expose-gc");
  const collectGarbage = runInNewContext("gc") as () => void;
  try {
    const files = githubRepositoryFiles({
      repoFullName: "acme/repo",
      githubToken: "fixture",
      ref: "main",
    });
    const probes = [
      "pyproject.toml",
      "requirements.txt",
      "rush.json",
      "nx.json",
    ];
    expect(
      await Promise.all(probes.map((path) => files.readText(path)))
    ).toEqual([null, null, null, null]);
    collectGarbage();
    await new Promise((resolve) => setTimeout(resolve, 20));
    collectGarbage();
    await new Promise((resolve) => setTimeout(resolve, PROBE_TIMEOUT_MS + 200));
    expect(rejections).toEqual([]);
  } finally {
    // Later test files in this worker must not inherit the flag.
    setFlagsFromString("--no-expose-gc");
    process.off("unhandledRejection", onRejection);
    server.closeAllConnections();
    server.close();
  }
});
