import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { vector } from "@electric-sql/pglite/vector";
import { afterAll, beforeAll, expect, test } from "vitest";
import { applyNeonMigrations } from "@/lib/db/neon-migrations";
import { SHIM_TYPE_PARSERS } from "@/lib/db/pool";
import {
  createSessionQueueLoader,
  type SessionQueueQuery,
} from "@/lib/control/session-queue-store";

const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const repo = "00000000-0000-4000-8000-000000000003";
const mission = "00000000-0000-4000-8000-000000000004";
const native = "00000000-0000-4000-8000-000000000010";
const slack = "00000000-0000-4000-8000-000000000011";
const idle = "00000000-0000-4000-8000-000000000012";
const foreign = "00000000-0000-4000-8000-000000000013";
const firstCall = "00000000-0000-4000-8000-000000000020";
const liveCall = "00000000-0000-4000-8000-000000000021";
const runCall = "00000000-0000-4000-8000-000000000022";
const foreignCall = "00000000-0000-4000-8000-000000000023";

const merged = {
  observedAt: "2026-12-01T10:00:00.000Z",
  repairRevision: "r1",
  pullRequest: {
    number: 741,
    url: "https://github.com/acme/widgets/pull/741",
    state: "merged",
    headSha: "abc",
    draft: false,
    mergeSha: "def",
  },
  checks: {
    state: "success",
    failed: [],
    pending: 0,
    total: 2,
    incomplete: false,
  },
  review: { state: "approved", unresolved: 0, incomplete: false },
  deployment: { state: "success", environment: "production", url: null },
};

let db: PGlite;
let load: ReturnType<typeof createSessionQueueLoader>;

beforeAll(async () => {
  db = await PGlite.create({
    extensions: { vector, pg_trgm, pgcrypto, uuid_ossp },
    parsers: Object.fromEntries(
      Object.entries(SHIM_TYPE_PARSERS).map(([oid, parse]) => [
        Number(oid),
        parse,
      ])
    ),
  });
  expect(
    (await applyNeonMigrations(db, { log: () => {}, warn: () => {} })).ok
  ).toBe(true);
  await db.exec(`
    insert into profiles(id) values ('${owner}'),('${other}');
    insert into workspaces(id,user_id,owner_user_id,name) values ('${repo}','${owner}','${owner}','Widgets');
    insert into repos(id,user_id,owner_user_id,workspace_id,full_name,owner,name) values ('${repo}','${owner}','${owner}','${repo}','acme/widgets','acme','widgets');
    insert into orchestration_runs(id,user_id,repo_id,title,slug,request,base_branch,spec_branch,integration_branch)
      values ('${mission}','${owner}','${repo}','Repository: acme/widgets','fix-rounding',
        E'Repository: acme/widgets (storefront)\\n\\nFix the checkout rounding bug. Add a test.','main','spec/fix','integration/fix');
    insert into ai_calls(id,user_id,type,model,repo_id) values ('${runCall}','${owner}','agent','fixture','${repo}');
    insert into external_agent_runs(id,user_id,repo_id,ai_call_id,idempotency_key,request_hash,harness,status,prompt,base_branch,working_branch,sandbox_id,metadata)
      values ('${slack}','${owner}','${repo}','${runCall}','slack-once','hash','mogplex','success','Mobile hero spacing','main','fix/hero','sbx-1',$json$${JSON.stringify({ delivery_progress: merged })}$json$);
    insert into control_sessions(id,user_id,title,project,repo_id,orchestration_run_id) values
      ('${native}','${owner}','Repository: acme/widgets (st','acme/widgets','${repo}','${mission}');
    insert into control_sessions(id,user_id,title,project,repo_id,external_run_id) values
      ('${slack}','${owner}','Mobile hero spacing','acme/widgets','${repo}','${slack}');
    insert into control_sessions(id,user_id,title) values ('${idle}','${owner}','Notes'), ('${foreign}','${other}','Not mine');
    insert into ai_calls(id,user_id,type,model,conversation_id,status,started_at) values
      ('${firstCall}','${owner}','chat','fixture','${native}','success','2026-12-01T10:00:00Z'),
      ('${liveCall}','${owner}','chat','fixture','${native}','streaming','2026-12-01T11:00:00Z'),
      ('${foreignCall}','${other}','chat','fixture','${foreign}','streaming','2026-12-01T11:00:00Z');
    insert into control_approvals(user_id,ai_call_id,tool_name,tool_call_id,summary,status,expires_at) values
      ('${owner}','${liveCall}','git_push','push-1','Push the branch','pending',null),
      ('${owner}','${firstCall}','git_push','push-0','Old push','pending','2026-01-01T00:00:00Z'),
      ('${owner}','${firstCall}','git_push','push-2','Approved push','approved',null);
    insert into control_tool_executions(ai_call_id,tool_call_id,user_id,tool_name,output,state,finished_at) values
      ('${firstCall}','pr-1','${owner}','github_create_pull_request','{"ok":true,"created":true,"pullRequestNumber":12}','completed','2026-12-01T10:05:00Z'),
      ('${firstCall}','pr-2','${owner}','github_create_pull_request','{"error":"denied"}','failed','2026-12-01T10:06:00Z');
  `);
  // Recorded costs; written after insert so the cost trigger cannot rewrite them.
  await db.exec(`
    update ai_calls set cost_usd = 0.10, cost_source = 'manual' where id = '${firstCall}';
    update ai_calls set cost_usd = 0.051, cost_source = 'manual' where id = '${liveCall}';
    update ai_calls set cost_usd = 0.30, cost_source = 'manual' where id = '${runCall}';
  `);
  // A live worktree of the mission. Its task and sandbox rows are not under test.
  await db.exec(`
    set session_replication_role = replica;
    insert into orchestration_worktrees(id,user_id,run_id,task_id,repo_id,sandbox_id,branch_name,base_branch,checkout_path,status)
      values ('00000000-0000-4000-8000-000000000030','${owner}','${mission}','00000000-0000-4000-8000-000000000031','${repo}',
        '00000000-0000-4000-8000-000000000032','mission/fix-rounding','main','/vercel/sandbox/.worktrees/00000000-0000-4000-8000-000000000030','active');
    set session_replication_role = origin;
  `);
  const query: SessionQueueQuery = async (sql, values) => ({
    rows: (await db.query(sql, values)).rows as Awaited<
      ReturnType<SessionQueueQuery>
    >["rows"],
  });
  load = createSessionQueueLoader(query);
}, 60_000);

afterAll(async () => {
  await db.close();
});

test("a native session waiting on an approval reports needs input with its branch, PR, cost, and task title", async () => {
  const queues = await load(owner, [native]);
  expect(queues.get(native)).toEqual({
    status: "needs_input",
    displayTitle: "Fix the checkout rounding bug.",
    repo: "acme/widgets",
    branch: "mission/fix-rounding",
    pullRequest: {
      number: 12,
      state: "open",
      draft: false,
      checks: null,
      ready: false,
    },
    costCents: 15,
    startedAt: null,
  });
});

test("an external run session reports its delivered pull request, sandbox branch, and run cost", async () => {
  const queues = await load(owner, [slack]);
  expect(queues.get(slack)).toMatchObject({
    status: "merged",
    displayTitle: "Mobile hero spacing",
    branch: "fix/hero",
    pullRequest: { number: 741, state: "merged", checks: "success" },
    costCents: 30,
  });
});

test("a session with no recorded work is done with unknown cost", async () => {
  const queues = await load(owner, [idle]);
  expect(queues.get(idle)).toMatchObject({
    status: "done",
    repo: null,
    branch: null,
    pullRequest: null,
    costCents: null,
  });
});

test("another user's sessions are never read", async () => {
  const queues = await load(owner, [foreign, idle]);
  expect([...queues.keys()]).toEqual([idle]);
  expect((await load(other, [native])).size).toBe(0);
});

test("resolving the approval returns the session to running", async () => {
  await db.query(
    "update control_approvals set status = 'approved' where tool_call_id = 'push-1'"
  );
  const queue = (await load(owner, [native])).get(native);
  expect(queue?.status).toBe("running");
  expect(Date.parse(queue?.startedAt ?? "")).toBe(
    Date.parse("2026-12-01T11:00:00Z")
  );
});

test("a later failed merge attempt keeps the successful pull request and its open state", async () => {
  await db.exec(`
    insert into control_tool_executions(ai_call_id,tool_call_id,user_id,tool_name,output,state,finished_at) values
      ('${liveCall}','merge-1','${owner}','github_merge_pull_request',
        '{"ok":false,"pullRequestNumber":12,"merged":false,"queued":false,"reason":"not mergeable"}','completed','2026-12-01T11:05:00Z');
    update ai_calls set status = 'success' where id = '${liveCall}';
  `);
  const queue = (await load(owner, [native])).get(native);
  expect(queue).toMatchObject({
    status: "pr_open",
    pullRequest: { number: 12, state: "open" },
  });
});
