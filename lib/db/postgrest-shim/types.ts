// Shared types and error helpers for the PostgREST shim.
import { isSchemaDriftError, SCHEMA_DRIFT_MESSAGE } from "@/lib/schema-drift";
import {
  reportSchemaDrift,
  type SchemaDriftOperation,
} from "@/lib/observability/schema-drift";

export type ShimError = {
  message: string;
  code: string;
  details: string | null;
  hint: string | null;
  // pg surfaces the violated constraint's name directly; call sites (e.g.
  // profile slug-collision retry) distinguish unique violations by it.
  constraint?: string;
};

export type ShimResult<T = unknown> = {
  data: T;
  error: ShimError | null;
  count: number | null;
  status: number;
  statusText: string;
};

export type PgError = Error & {
  code?: string;
  detail?: string;
  hint?: string;
  constraint?: string;
};

export async function toShimError(
  error: unknown,
  operation: SchemaDriftOperation
): Promise<ShimError> {
  const pgError = error as PgError;
  if (isSchemaDriftError(error)) {
    // Keep diagnostics on the server, while retaining SQLSTATE for callers
    // that deliberately support an optional table or an older schema.
    await reportSchemaDrift(error, operation);
    return {
      message: SCHEMA_DRIFT_MESSAGE,
      code: pgError.code ?? "SCHEMA_DRIFT",
      details: null,
      hint: null,
    };
  }
  return {
    message: pgError.message ?? String(error),
    code: pgError.code ?? "SHIM_ERROR",
    details: pgError.detail ?? null,
    hint: pgError.hint ?? null,
    ...(pgError.constraint ? { constraint: pgError.constraint } : {}),
  };
}

/**
 * PostgREST's single-object contract for `.single()` (exactly one row) and
 * `.maybeSingle()` (zero or one row): PGRST116 with status 406 otherwise.
 * Shared by table selects and rpc calls so the two cannot drift.
 */
export function narrowToOne(
  rows: unknown[],
  count: number | null,
  status: number,
  requireRow: boolean
): ShimResult {
  if (rows.length > 1 || (requireRow && rows.length === 0)) {
    return {
      data: null,
      error: noRowsError(rows.length),
      count,
      status: 406,
      statusText: "Not Acceptable",
    };
  }
  return {
    data: rows[0] ?? null,
    error: null,
    count,
    status,
    statusText: "OK",
  };
}

export function noRowsError(rowCount: number): ShimError {
  // PostgREST's code for "requested a single JSON object, got N != 1 rows" --
  // call sites check for it explicitly.
  return {
    message: `JSON object requested, multiple (or no) rows returned`,
    code: "PGRST116",
    details: `The result contains ${rowCount} rows`,
    hint: null,
  };
}
