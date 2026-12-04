import {
  loadUserEnabledModelSettings,
  type UserEnabledModelSettings,
} from "@/lib/models/default-model";
import type { ModelSurface } from "@/lib/models/surface-defaults";

/**
 * How long one process reuses a user's enabled-model settings (three reads:
 * the catalog, the user's switches, and their profile row). Ten seconds
 * covers a burst, such as parallel lanes starting together or a client
 * retrying, while keeping staleness short.
 *
 * Invalidation is per process. Every write path in this app calls
 * invalidateUserEnabledModelSettings, so a toggle is visible on the very next
 * request served by the same process. On serverless, the write and the next
 * chat request can land on different instances, and changes made outside the
 * app (the model sync cron rewriting a retired default, a catalog model being
 * hidden) invalidate nothing; this TTL is what bounds those. The gate never
 * rejects from a cached copy (it rereads before returning 403), so a stale
 * copy can only delay a model the user just turned off by at most this long,
 * and team policy and keys are still checked on every turn afterwards.
 */
export const ENABLED_MODEL_SETTINGS_TTL_MS = 10_000;

/**
 * Memory bound, not a limit on anyone: when full, expired entries go first,
 * then the oldest user, whose next request simply reads again.
 */
const MAX_CACHED_USERS = 10_000;

type Entry = { value: Promise<UserEnabledModelSettings>; expiresAt: number };

export type CachedEnabledModelSettings = UserEnabledModelSettings & {
  cached: boolean;
};

export type EnabledModelSettingsLoader = (
  userId: string,
  surface: ModelSurface
) => Promise<UserEnabledModelSettings>;

export function createEnabledModelSettingsCache({
  load,
  now = Date.now,
  ttlMs = ENABLED_MODEL_SETTINGS_TTL_MS,
  maxUsers = MAX_CACHED_USERS,
}: {
  load: EnabledModelSettingsLoader;
  now?: () => number;
  ttlMs?: number;
  maxUsers?: number;
}) {
  // userId -> entries per surface. Invalidation drops the user's map, so a
  // read that began before a settings change settles into the dropped map and
  // can never be served afterwards.
  const users = new Map<string, Map<ModelSurface, Entry>>();

  function reclaim() {
    const at = now();
    for (const [userId, entries] of users) {
      for (const [surface, entry] of entries)
        if (entry.expiresAt <= at) entries.delete(surface);
      if (entries.size === 0) users.delete(userId);
    }
    if (users.size < maxUsers) return;
    const oldest = users.keys().next().value;
    if (oldest !== undefined) users.delete(oldest);
  }

  function entriesFor(userId: string) {
    const existing = users.get(userId);
    if (existing) return existing;
    if (users.size >= maxUsers) reclaim();
    const entries = new Map<ModelSurface, Entry>();
    users.set(userId, entries);
    return entries;
  }

  /** Reads fresh and caches the result; concurrent callers share the read. */
  function refresh(userId: string, surface: ModelSurface) {
    const entries = entriesFor(userId);
    const value = Promise.resolve().then(() => load(userId, surface));
    const entry: Entry = { value, expiresAt: now() + ttlMs };
    entries.set(surface, entry);
    value
      .catch(() => {
        // Failures are never cached: the next request reads again.
        if (entries.get(surface) === entry) entries.delete(surface);
      })
      .then(() => {
        entry.expiresAt = now() + ttlMs;
      });
    return value;
  }

  /**
   * The user's settings, from the cache when a copy is current. `cached`
   * says whether this answer came from an earlier read (including one already
   * in flight) rather than a read made for this request.
   */
  async function get(
    userId: string,
    surface: ModelSurface
  ): Promise<CachedEnabledModelSettings> {
    let cached: Entry | undefined;
    try {
      cached = users.get(userId)?.get(surface);
      if (cached && cached.expiresAt <= now()) cached = undefined;
    } catch {
      cached = undefined;
    }
    if (cached) {
      try {
        return { ...(await cached.value), cached: true };
      } catch {
        // Fail open: a request that joined a failed read gets its own.
      }
    }
    return { ...(await refresh(userId, surface)), cached: false };
  }

  return {
    get,
    refresh,
    /** Drop every cached surface for the user after their settings change. */
    invalidate: (userId: string) => {
      users.delete(userId);
    },
    clear: () => users.clear(),
  };
}

export type EnabledModelSettingsCache = ReturnType<
  typeof createEnabledModelSettingsCache
>;

// One cache per process, even if the bundler loads this module more than once
// (route handlers in separate chunks), so a write path's invalidation reaches
// the cache the gate reads.
const PROCESS_CACHE_KEY = Symbol.for("mogplex.enabledModelSettingsCache");
type ProcessCacheHolder = {
  [PROCESS_CACHE_KEY]?: EnabledModelSettingsCache;
};
const holder = globalThis as ProcessCacheHolder;

/** The process-wide cache the enabled-model gate reads. Tests build their own. */
export const enabledModelSettingsCache: EnabledModelSettingsCache =
  holder[PROCESS_CACHE_KEY] ??
  (holder[PROCESS_CACHE_KEY] = createEnabledModelSettingsCache({
    load: loadUserEnabledModelSettings,
  }));

/**
 * Call after any write to the columns loadUserEnabledModelSettings reads
 * (user_model_preferences, and profiles.default_model, surface_models,
 * auto_enable_new_models, models_seen_at), whether or not the write
 * succeeded, so the user's next request in this process reads fresh.
 */
export function invalidateUserEnabledModelSettings(userId: string) {
  enabledModelSettingsCache.invalidate(userId);
}
