import { describe, expect, it } from "vitest";
import type { UserEnabledModelSettings } from "@/lib/models/default-model";
import {
  createEnabledModelSettingsCache,
  ENABLED_MODEL_SETTINGS_TTL_MS,
} from "@/lib/models/enabled-model-settings-cache";
import type { ModelSurface } from "@/lib/models/surface-defaults";

function settings(...ids: string[]): UserEnabledModelSettings {
  return { enabledModelIds: new Set(ids), defaultModelId: ids[0] ?? null };
}

/** A loader at the database boundary that counts reads per user and surface. */
function counter(
  answer: (userId: string, surface: ModelSurface) => UserEnabledModelSettings
) {
  const reads: string[] = [];
  let failNext = 0;
  return {
    reads,
    failNext: (count = 1) => {
      failNext = count;
    },
    load: async (userId: string, surface: ModelSurface) => {
      reads.push(`${userId}:${surface}`);
      if (failNext > 0) {
        failNext -= 1;
        throw new Error("Database unavailable");
      }
      return answer(userId, surface);
    },
  };
}

function clock(start = 1_000_000) {
  let current = start;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

describe("enabled-model settings cache", () => {
  it("should serve repeat requests from one read within the TTL", async () => {
    const db = counter(() => settings("openai/gpt-5.2"));
    const time = clock();
    const cache = createEnabledModelSettingsCache({
      load: db.load,
      now: time.now,
    });

    const first = await cache.get("user-1", "control");
    time.advance(ENABLED_MODEL_SETTINGS_TTL_MS - 1);
    const second = await cache.get("user-1", "control");

    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.enabledModelIds.has("openai/gpt-5.2")).toBe(true);
    expect(db.reads).toEqual(["user-1:control"]);
  });

  it("should share one read across a concurrent burst", async () => {
    const db = counter(() => settings("openai/gpt-5.2"));
    const cache = createEnabledModelSettingsCache({ load: db.load });

    await Promise.all(
      Array.from({ length: 8 }, () => cache.get("user-1", "chat"))
    );

    expect(db.reads).toEqual(["user-1:chat"]);
  });

  it("should read again once the TTL has passed", async () => {
    const db = counter(() => settings("openai/gpt-5.2"));
    const time = clock();
    const cache = createEnabledModelSettingsCache({
      load: db.load,
      now: time.now,
    });

    await cache.get("user-1", "control");
    time.advance(ENABLED_MODEL_SETTINGS_TTL_MS);
    await cache.get("user-1", "control");

    expect(db.reads).toEqual(["user-1:control", "user-1:control"]);
  });

  it("should read fresh on the next request after the user's settings are invalidated", async () => {
    let enabled = ["openai/gpt-5.2"];
    const db = counter(() => settings(...enabled));
    const cache = createEnabledModelSettingsCache({ load: db.load });

    await cache.get("user-1", "control");
    await cache.get("user-1", "chat");
    enabled = [];
    cache.invalidate("user-1");

    expect((await cache.get("user-1", "control")).enabledModelIds.size).toBe(0);
    expect((await cache.get("user-1", "chat")).enabledModelIds.size).toBe(0);
    expect(db.reads).toHaveLength(4);
  });

  it("should not keep a read that started before an invalidation", async () => {
    const pending: Array<(value: UserEnabledModelSettings) => void> = [];
    const reads: string[] = [];
    const cache = createEnabledModelSettingsCache({
      load: (userId) => {
        reads.push(userId);
        if (reads.length === 1)
          return new Promise((resolve) => {
            pending.push(resolve);
          });
        return Promise.resolve(settings());
      },
    });

    const before = cache.get("user-1", "control");
    cache.invalidate("user-1");
    const after = await cache.get("user-1", "control");
    for (const release of pending) release(settings("openai/gpt-5.2"));
    await before;

    expect(after.enabledModelIds.size).toBe(0);
    expect((await cache.get("user-1", "control")).enabledModelIds.size).toBe(0);
    expect(reads).toHaveLength(2);
  });

  it("should keep each user's and each surface's settings separate", async () => {
    const db = counter((userId, surface) =>
      settings(`${userId}/${surface}-model`)
    );
    const cache = createEnabledModelSettingsCache({ load: db.load });

    const one = await cache.get("user-1", "control");
    const two = await cache.get("user-2", "control");
    const oneChat = await cache.get("user-1", "chat");
    cache.invalidate("user-2");
    await cache.get("user-1", "control");

    expect([...one.enabledModelIds]).toEqual(["user-1/control-model"]);
    expect([...two.enabledModelIds]).toEqual(["user-2/control-model"]);
    expect([...oneChat.enabledModelIds]).toEqual(["user-1/chat-model"]);
    expect(db.reads).toEqual([
      "user-1:control",
      "user-2:control",
      "user-1:chat",
    ]);
  });

  it("should never cache a failed read", async () => {
    const db = counter(() => settings("openai/gpt-5.2"));
    const cache = createEnabledModelSettingsCache({ load: db.load });
    db.failNext();

    await expect(cache.get("user-1", "control")).rejects.toThrow(
      "Database unavailable"
    );
    const next = await cache.get("user-1", "control");

    expect(next.enabledModelIds.has("openai/gpt-5.2")).toBe(true);
    expect(db.reads).toHaveLength(2);
  });

  it("should give a request that joined a failed read its own fresh read", async () => {
    const db = counter(() => settings("openai/gpt-5.2"));
    const cache = createEnabledModelSettingsCache({ load: db.load });
    db.failNext();

    const [leader, joiner] = await Promise.allSettled([
      cache.get("user-1", "control"),
      cache.get("user-1", "control"),
    ]);

    expect(leader.status).toBe("rejected");
    expect(joiner).toMatchObject({ status: "fulfilled" });
    expect(db.reads).toHaveLength(2);
  });

  it("should read fresh and replace the cached copy on refresh", async () => {
    let enabled = ["openai/gpt-5.2"];
    const db = counter(() => settings(...enabled));
    const cache = createEnabledModelSettingsCache({ load: db.load });

    await cache.get("user-1", "control");
    enabled = ["anthropic/claude"];
    const fresh = await cache.refresh("user-1", "control");
    const cached = await cache.get("user-1", "control");

    expect([...fresh.enabledModelIds]).toEqual(["anthropic/claude"]);
    expect([...cached.enabledModelIds]).toEqual(["anthropic/claude"]);
    expect(db.reads).toHaveLength(2);
  });

  it("should drop the oldest user rather than refuse anyone when it is full", async () => {
    const db = counter((userId) => settings(`${userId}/model`));
    const cache = createEnabledModelSettingsCache({
      load: db.load,
      maxUsers: 2,
    });

    await cache.get("user-1", "control");
    await cache.get("user-2", "control");
    await cache.get("user-3", "control");
    await cache.get("user-3", "control");
    await cache.get("user-1", "control");

    expect(db.reads).toEqual([
      "user-1:control",
      "user-2:control",
      "user-3:control",
      "user-1:control",
    ]);
  });
});
