import { isRecord } from "@/lib/utils/type-guards";
import { jsonObjectRequiredResponse } from "@/lib/api/parse-json-body";
import { NextResponse } from "next/server";

import { defaultNewArrivalsDeps, type NewArrivalsDeps } from "./_lib/deps";
import {
  jsonError,
  resolveArrivalsOrError,
  scopeArrivalsForPopup,
  toPopupModel,
  loadSettings,
  reconcileFeatureOff,
  acknowledgeSilently,
  applyPopupAction,
  applySettingsPatch,
  isPopupAction,
  parseSettingsPatch,
} from "./_lib/handlers";

export function createNewArrivalsGetHandler(
  overrides: Partial<NewArrivalsDeps> = {}
) {
  const deps: NewArrivalsDeps = { ...defaultNewArrivalsDeps, ...overrides };

  return async function GET() {
    const userId = await deps.getUserId();
    if (!userId) {
      return NextResponse.json({
        models: [],
        autoEnable: true,
        announce: true,
      });
    }

    const loaded = await loadSettings(deps, userId);
    if ("error" in loaded) return loaded.error;
    const { settings } = loaded;

    const resolved = await resolveArrivalsOrError(deps, userId, settings);
    if ("error" in resolved) return resolved.error;
    const newModels = resolved.arrivals;
    const announce = settings.announce_new_models !== false;

    if (!settings.auto_enable_new_models) {
      return reconcileFeatureOff(deps, userId, newModels, announce);
    }

    if (!announce) {
      return acknowledgeSilently(deps, userId, newModels);
    }

    // Feature on: new models are already enabled by default. Surface them for
    // the popup, leaving models_seen_at untouched until the user acknowledges.
    // Scope the popup to models the user can actually use in at least one of
    // their scopes (personal or any team) so it never advertises a model they
    // cannot reach or are not allowed to use anywhere. Bookkeeping (cursor,
    // disable) stays whole-catalog; only the displayed set is scoped.
    const scoped = await scopeArrivalsForPopup(deps, userId, newModels);
    if ("error" in scoped) return scoped.error;

    // `degraded` is the server half of "some models may be hidden": dropping a
    // team scope whose allowlist we could not read is the right fail-closed
    // call, but a silently shorter list is indistinguishable from a genuinely
    // empty one without it. The popup does not render the hint yet — #769 —
    // so today this only documents the response. What it does already do is
    // gate the acknowledge path, which is the part that would have lost data.
    return NextResponse.json({
      models: scoped.models.map(toPopupModel),
      autoEnable: true,
      announce: true,
      ...(scoped.degraded ? { degraded: true } : {}),
    });
  };
}

export const GET = createNewArrivalsGetHandler();

export function createNewArrivalsPostHandler(
  overrides: Partial<NewArrivalsDeps> = {}
) {
  const deps: NewArrivalsDeps = { ...defaultNewArrivalsDeps, ...overrides };

  return async function POST(request: Request) {
    const userId = await deps.requireUserId();
    if (userId instanceof Response) return userId;

    let body: { action?: unknown };
    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON body", 400);
    }
    if (!isRecord(body)) return jsonObjectRequiredResponse();

    const action = body.action;
    if (!isPopupAction(action)) {
      return jsonError("action must be 'dismiss', 'disable' or 'hide'", 400);
    }

    const loaded = await loadSettings(deps, userId);
    if ("error" in loaded) return loaded.error;

    const resolved = await resolveArrivalsOrError(
      deps,
      userId,
      loaded.settings
    );
    if ("error" in resolved) return resolved.error;

    return applyPopupAction(deps, userId, action, resolved.arrivals);
  };
}

export const POST = createNewArrivalsPostHandler();

export function createNewArrivalsPatchHandler(
  overrides: Partial<NewArrivalsDeps> = {}
) {
  const deps: NewArrivalsDeps = { ...defaultNewArrivalsDeps, ...overrides };

  return async function PATCH(request: Request) {
    const userId = await deps.requireUserId();
    if (userId instanceof Response) return userId;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    if (!isRecord(body)) return jsonObjectRequiredResponse();

    const parsed = parseSettingsPatch(body);
    if ("error" in parsed) return parsed.error;

    return applySettingsPatch(deps, userId, parsed.patch);
  };
}

export const PATCH = createNewArrivalsPatchHandler();
