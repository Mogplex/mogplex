/* Product crops for the /how-it-works stages, drawn in the landing's crop
   pattern (landing-sections.css `.lb-crop`/`.lb-ui`): a static slice of the
   app for each stage of a run. Every row is something the product has:
   real trigger events, the agent node's own settings, a sandbox keyed by
   repo and branch, tool calls, pull request checks, and the run record. */

import type { ReactNode } from "react";

import {
  StDone,
  StQueued,
  StRun,
} from "@/components/marketing/landing-v2/control-frame-icons";

import "./landing-sections.css";
import "./how-it-works.css";

export type RunStageId =
  | "event"
  | "pipeline"
  | "sandbox"
  | "agent"
  | "gates"
  | "trace";

type Row = readonly [icon: ReactNode, key: string, value: string];

function Dot() {
  return <span className="hiw-dot" aria-hidden />;
}

function KvCrop({
  head,
  sub,
  rows,
}: {
  head: string;
  sub?: string;
  rows: readonly Row[];
}) {
  return (
    <div className="lb-ui">
      <div className="lb-ui-head">
        {head}
        {sub ? <span className="lb-t4">{sub}</span> : null}
      </div>
      {rows.map(([icon, key, value]) => (
        <div className="lb-ui-row lb-g-kv" key={key}>
          {icon}
          <span className="lb-t3">{key}</span>
          <span className="lb-t1">{value}</span>
        </div>
      ))}
    </div>
  );
}

const TOOL_CALLS = [
  {
    done: true,
    tool: "read_file",
    detail: "api/e2e/checkout.spec.ts",
    time: "0.6s",
  },
  {
    done: true,
    tool: "edit_file",
    detail: "api/src/checkout/session.ts",
    time: "48s",
  },
  {
    done: true,
    tool: "run_command",
    detail: "pnpm test --filter checkout",
    time: "1m 12s",
  },
  {
    done: true,
    tool: "run_command",
    detail: "pnpm lint",
    time: "7.4s",
  },
  { done: false, tool: "open_pr", detail: "acme/api", time: "" },
] as const;

const CROPS: Record<RunStageId, ReactNode> = {
  event: (
    <KvCrop
      head="Triggers"
      sub="Fix flaky tests"
      rows={[
        [<Dot key="i" />, "Issue opened", "acme/api"],
        [<Dot key="c" />, "CI failure", "main · e2e"],
        [<Dot key="s" />, "Schedule", "Weekdays at 09:00"],
        [<Dot key="m" />, "Slack mention", "#eng-api"],
        [<Dot key="w" />, "Webhook", "From your service"],
      ]}
    />
  ),
  pipeline: (
    <KvCrop
      head="Agent"
      sub="Fix flaky tests"
      rows={[
        [<Dot key="h" />, "Harness", "Claude Code"],
        [<Dot key="r" />, "Role", "Task"],
        [<Dot key="m" />, "Model", "Default from settings"],
        [<Dot key="a" />, "Tool calls", "Require approval"],
        [<Dot key="g" />, "Auto-merge", "Off"],
      ]}
    />
  ),
  sandbox: (
    <KvCrop
      head="Sandbox"
      sub="vm-9c2e"
      rows={[
        [<StRun key="s" />, "Status", "Running"],
        [<Dot key="r" />, "Repository", "acme/api"],
        [<Dot key="b" />, "Branch", "fix/flaky-checkout"],
        [<Dot key="w" />, "Working dir", "/vercel/sandbox"],
        [<Dot key="i" />, "When idle", "Stopped automatically"],
      ]}
    />
  ),
  agent: (
    <div className="lb-ui">
      <div className="lb-ui-head">
        Run 5307 <span className="lb-t4">Claude Code</span>
      </div>
      {TOOL_CALLS.map(({ done, tool, detail, time }) => (
        <div className="lb-ui-row hiw-g-call" key={detail}>
          {done ? <StDone /> : <StRun />}
          <span className="lb-main-t">
            <span className="lb-mono">{tool}</span>{" "}
            <span className="lb-t3">{detail}</span>
          </span>
          <span className="lb-sub">{time}</span>
        </div>
      ))}
    </div>
  ),
  gates: (
    <KvCrop
      head="acme/api#312"
      sub="Fix flaky checkout e2e"
      rows={[
        [<StDone key="l" />, "lint", "Passed"],
        [<StDone key="b" />, "build", "Passed"],
        [<StDone key="e" />, "e2e", "Passed"],
        [<StDone key="p" />, "PR review", "2 suggestions"],
        [<StQueued key="r" />, "Required review", "Waiting for CODEOWNERS"],
      ]}
    />
  ),
  trace: (
    <KvCrop
      head="Run 5307"
      sub="Completed"
      rows={[
        [<Dot key="t" />, "Started by", "CI failure on main"],
        [<Dot key="h" />, "Agent", "Claude Code"],
        [<Dot key="p" />, "Pull request", "acme/api#312"],
        [<Dot key="d" />, "Duration", "3m 41s"],
        [<Dot key="c" />, "Cost", "$1.64 · 63.8k tokens"],
      ]}
    />
  ),
};

/** The app crop beside one stage of the run; decorative, so hidden from AT. */
export function RunStageCrop({ id }: { id: RunStageId }) {
  return (
    <div className="stage-crop" data-testid={`stage-crop-${id}`} aria-hidden>
      <div className="lb-crop">{CROPS[id]}</div>
    </div>
  );
}
