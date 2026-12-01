import type { UIMessage } from "ai";
import { redactSecretsInValue } from "@/lib/ai-telemetry";
import { getNeonPool } from "@/lib/db/pool";
import { placeOperatorCommandMessage } from "./operator-commands";

type Query = (
  sql: string,
  values: unknown[]
) => Promise<{ rows: Array<Record<string, unknown>> }>;

/** Runs `run` in one transaction, so the row lock spans read and write. */
export type OperatorCommandDb = {
  query: Query;
  transaction: <T>(run: (query: Query) => Promise<T>) => Promise<T>;
};

function neonDb(): OperatorCommandDb {
  const query: Query = (sql, values) => getNeonPool().query(sql, values);
  return {
    query,
    async transaction(run) {
      const client = await getNeonPool().connect();
      try {
        await client.query("BEGIN");
        const result = await run((sql, values) => client.query(sql, values));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

const LATEST_CONTROL_CALL = `SELECT status FROM ai_calls
  WHERE conversation_id = $1 AND user_id = $2 AND metadata @> '{"surface":"control"}'::jsonb
  ORDER BY started_at DESC LIMIT 1`;

async function isTurnActive(query: Query, userId: string, sessionId: string) {
  const { rows } = await query(LATEST_CONTROL_CALL, [sessionId, userId]);
  const status = rows[0]?.status;
  return status === "pending" || status === "streaming";
}

export type OperatorCommandSession = { id: string; repoId: string | null };

export function createOperatorCommandStore(db: OperatorCommandDb = neonDb()) {
  return {
    async loadSession(
      userId: string,
      sessionId: string
    ): Promise<OperatorCommandSession | null> {
      const { rows } = await db.query(
        `SELECT id, repo_id FROM control_sessions WHERE id = $1 AND user_id = $2 AND archived = false`,
        [sessionId, userId]
      );
      const row = rows[0];
      if (!row) return null;
      return {
        id: String(row.id),
        repoId: typeof row.repo_id === "string" ? row.repo_id : null,
      };
    },

    /**
     * Store one operator note in the session transcript. Same row lock as
     * control_save_messages, so it serializes with the turn's own saves.
     */
    async save(
      userId: string,
      sessionId: string,
      message: UIMessage
    ): Promise<"saved" | "exists" | "not_found"> {
      const stored = redactSecretsInValue(message);
      return db.transaction(async (query) => {
        const { rows } = await query(
          `SELECT messages FROM control_sessions WHERE id = $1 AND user_id = $2 AND archived = false FOR UPDATE`,
          [sessionId, userId]
        );
        if (!rows[0]) return "not_found";
        const messages = Array.isArray(rows[0].messages)
          ? (rows[0].messages as Array<Record<string, unknown>>)
          : [];
        const next = placeOperatorCommandMessage(
          messages,
          stored as unknown as Record<string, unknown>,
          { turnActive: await isTurnActive(query, userId, sessionId) }
        );
        if (!next) return "exists";
        await query(
          `UPDATE control_sessions SET messages = $3::jsonb, updated_at = clock_timestamp() WHERE id = $1 AND user_id = $2`,
          [sessionId, userId, JSON.stringify(next)]
        );
        return "saved";
      });
    },
  };
}

export type OperatorCommandStore = ReturnType<
  typeof createOperatorCommandStore
>;
