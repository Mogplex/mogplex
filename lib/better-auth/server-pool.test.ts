import type { Pool } from "pg";
import { afterAll, expect, it, vi } from "vitest";
import { auth } from "./server";

const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);

afterAll(() => {
  warning.mockRestore();
});

// MOGPLEX-1Z: pg emits "error" on the pool when Neon drops an idle
// connection. With no listener, Node rethrows it and the function crashes.
it("should survive an idle connection error on the Better Auth pool", () => {
  const pool = auth.options.database as Pool;
  const error = Object.assign(new Error("Connection terminated unexpectedly"), {
    code: "ECONNRESET",
    client: { password: "private-client-field" },
  });

  expect(() => pool.emit("error", error)).not.toThrow();
  expect(warning).toHaveBeenCalledWith(
    "[auth/pool] Database connection failed",
    {
      name: "Error",
      message: error.message,
      code: "ECONNRESET",
    }
  );
});
