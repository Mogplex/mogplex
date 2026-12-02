import { isRecord } from "@/lib/utils/type-guards";

export type ParseJsonBodyOptions = {
  /**
   * Answer 400 unless the body is a JSON object. Set it on routes that read
   * fields from the body, so `null`, arrays and primitives get a 400 instead
   * of reaching a property access and becoming a 500.
   */
  requireObject?: boolean;
};

/**
 * Builds the 400 response for a body that is not valid JSON.
 */
export function invalidJsonBodyResponse(): Response {
  return Response.json({ error: "Invalid JSON body." }, { status: 400 });
}

/**
 * Builds the 400 response for a body that parsed but is not a JSON object.
 */
export function jsonObjectRequiredResponse(): Response {
  return Response.json(
    { error: "Request body must be a JSON object." },
    { status: 400 }
  );
}

/**
 * Parse JSON only; callers keep their existing body validation.
 * The default matches Request.json() for mechanical migrations of existing
 * routes. A type argument describes the expected body, not runtime validation.
 * With `requireObject`, any body other than a JSON object also gets a 400.
 */
export async function parseJsonBody<T = Awaited<ReturnType<Request["json"]>>>(
  request: Request,
  options: ParseJsonBodyOptions = {}
): Promise<{ ok: true; body: T } | { ok: false; response: Response }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: invalidJsonBodyResponse() };
  }
  if (options.requireObject && !isRecord(body)) {
    return { ok: false, response: jsonObjectRequiredResponse() };
  }
  return { ok: true, body: body as T };
}

/**
 * Reads a body that may be left out. An empty body means `{}`. A body that
 * cannot be read, is not valid JSON, or is not a JSON object gets a 400, so a
 * broken request is never handled as if it had no body.
 */
export async function parseOptionalJsonObjectBody(
  request: Request
): Promise<
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; response: Response }
> {
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, response: invalidJsonBodyResponse() };
  }
  if (!text.trim()) return { ok: true, body: {} };
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false, response: invalidJsonBodyResponse() };
  }
  if (!isRecord(body)) {
    return { ok: false, response: jsonObjectRequiredResponse() };
  }
  return { ok: true, body };
}
