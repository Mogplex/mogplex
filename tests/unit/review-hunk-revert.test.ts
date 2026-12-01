import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildHunkRevertScript } from "../../lib/review/hunk-revert";
import { buildFileDiffScript } from "../../lib/sandbox/changes";
import {
  composeHunkPatch,
  parseUnifiedDiff,
  type FileDiff,
} from "../../lib/review/hunks";

process.env.NEXT_PUBLIC_SUPABASE_URL ||= "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

const ORIGINAL = `${Array.from({ length: 30 }, (_, n) => `line ${n + 1}`).join("\n")}\n`;

type Repo = {
  cwd: string;
  git: (...args: string[]) => string;
  read: (path: string) => string;
  write: (path: string, text: string) => void;
  cleanup: () => void;
};

function makeRepo(files: Record<string, string>): Repo {
  const cwd = mkdtempSync(join(tmpdir(), "mogplex-hunk-"));
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (key.startsWith("GIT_")) delete env[key];
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8" });
  const write = (path: string, text: string) =>
    writeFileSync(join(cwd, path), text);
  git("init", "-q");
  for (const [path, text] of Object.entries(files)) write(path, text);
  git("add", ".");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=f@example.test",
    "commit",
    "-qm",
    "init"
  );
  return {
    cwd,
    git,
    read: (path) => readFileSync(join(cwd, path), "utf8"),
    write,
    cleanup: () => rmSync(cwd, { recursive: true, force: true }),
  };
}

/** A sandbox stand-in that runs route scripts against a real checkout. */
function localSandbox(repo: Repo) {
  const scripts: string[] = [];
  const sandbox = {
    runCommand: async (input: { args: string[] }) => {
      const script = input.args[1] ?? "";
      scripts.push(script);
      const result = spawnSync("sh", ["-c", script], {
        cwd: repo.cwd,
        encoding: "utf8",
      });
      return {
        stdout: async () => result.stdout,
        stderr: async () => result.stderr,
        wait: async () => ({ exitCode: result.status }),
      };
    },
  };
  return { sandbox, scripts };
}

function context(sandbox: unknown) {
  return async () =>
    ({
      ok: true,
      auth: { userId: "user-1" },
      record: {
        sandbox_id: "vm-1",
        root_directory: null,
        working_branch: "mogplex/agent-1",
        base_branch: "main",
        vercel_team_id: null,
        vercel_project_id: null,
        repo: null,
      },
      repo: null,
      rootDirectory: null,
      context: {},
      sandbox,
    }) as never;
}

const params = { params: Promise.resolve({ id: "sandbox-record-1" }) };
const noop = async () => undefined;

async function handlerFor(sandbox: unknown) {
  const { createSandboxChangesPostHandler } =
    await import("../../lib/sandbox/changes-route");
  return createSandboxChangesPostHandler({
    loadOwnedSandboxRouteContext: context(sandbox),
    renewSandboxActivityLease: noop as never,
    touchSandboxLastActive: noop as never,
  });
}

function revertRequest(body: Record<string, unknown>) {
  return new Request("https://app.test/api/sandbox/sandbox-record-1/changes", {
    method: "POST",
    body: JSON.stringify({ action: "revert_hunk", ...body }),
  });
}

function diffOf(repo: Repo, path: string): FileDiff {
  const [file] = parseUnifiedDiff(repo.git("diff", "HEAD", "--", path));
  if (!file) throw new Error(`no diff for ${path}`);
  return file;
}

test("revert_hunk restores one hunk and keeps the file's other changes", async () => {
  const repo = makeRepo({ "multi.txt": ORIGINAL });
  try {
    repo.write(
      "multi.txt",
      ORIGINAL.replace("line 3\n", "line three\n").replace(
        "line 25\n",
        "line twenty-five\n"
      )
    );
    const [first, second] = diffOf(repo, "multi.txt").hunks;
    const { sandbox } = localSandbox(repo);
    const response = await (
      await handlerFor(sandbox)
    )(revertRequest({ path: "multi.txt", hunk: first?.raw }), params);
    assert.equal(response.status, 200, await response.clone().text());
    const body = (await response.json()) as {
      reverted: string[];
      changes: { files: Array<{ path: string }> };
    };
    assert.deepEqual(body.reverted, ["multi.txt"]);
    assert.deepEqual(
      body.changes.files.map((file) => file.path),
      ["multi.txt"]
    );
    assert.equal(
      repo.read("multi.txt"),
      ORIGINAL.replace("line 25\n", "line twenty-five\n")
    );
    assert.equal(diffOf(repo, "multi.txt").hunks[0]?.raw, second?.raw);
  } finally {
    repo.cleanup();
  }
});

test("revert_hunk handles a missing newline at end of file", async () => {
  const repo = makeRepo({ "eof.txt": "alpha\nbeta\ngamma" });
  try {
    repo.write("eof.txt", "alpha\nbeta\nGAMMA");
    const [hunk] = diffOf(repo, "eof.txt").hunks;
    const { sandbox } = localSandbox(repo);
    const response = await (
      await handlerFor(sandbox)
    )(revertRequest({ path: "eof.txt", hunk: hunk?.raw }), params);
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(repo.read("eof.txt"), "alpha\nbeta\ngamma");
  } finally {
    repo.cleanup();
  }
});

test("a renamed file's hunk reverses in place and keeps the rename", () => {
  const repo = makeRepo({ "old name.txt": ORIGINAL });
  try {
    const path = "new name ü.txt";
    repo.git("mv", "old name.txt", path);
    repo.write(path, ORIGINAL.replace("line 3\n", "line three\n"));
    const [file] = parseUnifiedDiff(
      repo.git("diff", "-M", "HEAD", "--", "old name.txt", path)
    );
    assert.equal(file?.isRename, true);
    const hunk = file?.hunks[0];
    if (!file || !hunk) throw new Error("expected a rename hunk");
    execFileSync(
      "sh",
      ["-c", buildHunkRevertScript(composeHunkPatch(file, hunk))],
      {
        cwd: repo.cwd,
      }
    );
    assert.equal(repo.read(path), ORIGINAL);
    assert.equal(existsSync(join(repo.cwd, "old name.txt")), false);
  } finally {
    repo.cleanup();
  }
});

test("revert_hunk matches the displayed hunk whatever the checkout's diff config", async () => {
  const repo = makeRepo({ "multi.txt": ORIGINAL });
  try {
    repo.git("config", "color.ui", "always");
    repo.git("config", "diff.noprefix", "true");
    repo.write("multi.txt", ORIGINAL.replace("line 3\n", "line three\n"));
    // The hunk exactly as the review view shows it (GET ?path=).
    const shown = spawnSync("sh", ["-c", buildFileDiffScript("multi.txt")], {
      cwd: repo.cwd,
      encoding: "utf8",
    }).stdout;
    const hunk = parseUnifiedDiff(shown)[0]?.hunks[0];
    const { sandbox } = localSandbox(repo);
    const response = await (
      await handlerFor(sandbox)
    )(revertRequest({ path: "multi.txt", hunk: hunk?.raw }), params);
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(repo.read("multi.txt"), ORIGINAL);
  } finally {
    repo.cleanup();
  }
});

test("revert_hunk refuses a hunk that no longer matches and leaves the file alone", async () => {
  const repo = makeRepo({ "multi.txt": ORIGINAL });
  try {
    repo.write("multi.txt", ORIGINAL.replace("line 3\n", "line three\n"));
    const stale = diffOf(repo, "multi.txt").hunks[0]?.raw;
    const edited = ORIGINAL.replace("line 3\n", "line THREE\n");
    repo.write("multi.txt", edited);
    const { sandbox } = localSandbox(repo);
    const response = await (
      await handlerFor(sandbox)
    )(revertRequest({ path: "multi.txt", hunk: stale }), params);
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /no longer matches/);
    assert.equal(repo.read("multi.txt"), edited);
  } finally {
    repo.cleanup();
  }
});

test("revert_hunk sends new files to whole-file revert", async () => {
  const repo = makeRepo({ "keep.txt": "keep\n" });
  try {
    repo.write("added.txt", "fresh\n");
    repo.git("add", "added.txt");
    const [hunk] = diffOf(repo, "added.txt").hunks;
    const { sandbox } = localSandbox(repo);
    const response = await (
      await handlerFor(sandbox)
    )(revertRequest({ path: "added.txt", hunk: hunk?.raw }), params);
    assert.equal(response.status, 409);
    assert.equal(repo.read("added.txt"), "fresh\n");
  } finally {
    repo.cleanup();
  }
});

test("revert_hunk reports a patch that no longer applies and skips the status read", async () => {
  const patch = "--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-a\n+b\n";
  const scripts: string[] = [];
  const sandbox = {
    runCommand: async (input: { args: string[] }) => {
      const script = input.args[1] ?? "";
      scripts.push(script);
      const applying = script.includes("git apply");
      return {
        stdout: async () => (applying ? "" : patch),
        stderr: async () => (applying ? "error: patch failed: a.txt:1" : ""),
        wait: async () => ({ exitCode: applying ? 1 : 0 }),
      };
    },
  };
  const response = await (
    await handlerFor(sandbox)
  )(revertRequest({ path: "a.txt", hunk: "@@ -1 +1 @@\n-a\n+b\n" }), params);
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    error: "error: patch failed: a.txt:1",
  });
  assert.equal(scripts.length, 2);
});

test("revert_hunk validates input before loading the sandbox", async () => {
  const { createSandboxChangesPostHandler } =
    await import("../../lib/sandbox/changes-route");
  let loaded = 0;
  const handler = createSandboxChangesPostHandler({
    loadOwnedSandboxRouteContext: (async () => {
      loaded += 1;
      throw new Error("unreachable");
    }) as never,
  });
  for (const body of [
    { path: "../etc/passwd", hunk: "@@ -1 +1 @@\n-a\n+b\n" },
    { path: "/abs.txt", hunk: "@@ -1 +1 @@\n-a\n+b\n" },
    { path: "a.txt", hunk: "rm -rf /" },
    { path: "a.txt" },
  ]) {
    const response = await handler(revertRequest(body), params);
    assert.equal(response.status, 400, JSON.stringify(body));
  }
  assert.equal(loaded, 0);
});

test("revert_hunk does not touch a sandbox the caller does not own", async () => {
  const { createSandboxChangesPostHandler } =
    await import("../../lib/sandbox/changes-route");
  let ran = 0;
  const handler = createSandboxChangesPostHandler({
    loadOwnedSandboxRouteContext: (async () => ({
      ok: false,
      status: 404,
      error: "Sandbox not found",
    })) as never,
    runExec: async () => {
      ran += 1;
      throw new Error("unreachable");
    },
  });
  const response = await handler(
    revertRequest({ path: "a.txt", hunk: "@@ -1 +1 @@\n-a\n+b\n" }),
    params
  );
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Sandbox not found" });
  assert.equal(ran, 0);
});
