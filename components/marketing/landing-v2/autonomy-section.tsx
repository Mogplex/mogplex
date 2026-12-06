/* "Autonomy is a dial": the board's third section. The head, the run trace
   frame and three facts follow the board. The run-policies, connections
   and roles cards below them are kept from the previous landing until the
   keep-or-drop decision on them (HOME-12), restyled as board cards and
   worded to claim only what the product enforces. */

import type { ReactNode } from "react";

import { SectionHead } from "./section-head";
import { TraceFrame } from "./trace-frame";

import "../landing-trace.css";

const FEATURES: { title: string; body: string; icon: ReactNode }[] = [
  {
    title: "Isolated cloud sandboxes",
    body: "Hosted runs execute in a cloud microVM that holds a clone of your repo, separate for each user, repo, and branch.",
    icon: (
      <path d="M8 1.75l5.5 3v6.5L8 14.25l-5.5-3v-6.5zM2.5 4.75L8 7.75l5.5-3M8 7.75v6.5" />
    ),
  },
  {
    title: "Bring your own keys",
    body: "Use hosted models at published rates, or route calls through your own Anthropic, OpenAI, or AI Gateway key.",
    icon: (
      <>
        <circle cx="5.5" cy="10.5" r="2.75" />
        <path d="M7.5 8.5l5.5-5.5M11 5l1.5 1.5M9.5 6.5l1.25 1.25" />
      </>
    ),
  },
  {
    title: "Built for teams",
    body: "Owners and admins set roles and capacity. Member, key, and GitHub changes land in the audit log.",
    icon: (
      <>
        <circle cx="6" cy="5.5" r="2.25" />
        <path d="M2 13c0-2.2 1.8-3.75 4-3.75S10 10.8 10 13M10.5 3.5a2.25 2.25 0 0 1 0 4.25M12 9.5c1.25.5 2 1.75 2 3.5" />
      </>
    ),
  },
];

/* Each row is something Control enforces: protected-branch mutations need
   approval (lib/agents/orchestrator/policy.ts), risky shell commands are
   gated (lib/decisions command_risk), connections run auto or ask, and the
   sandbox reaper stops idle VMs. */
const RUN_POLICIES = [
  ["Protected branches", "No direct pushes"],
  ["Risky commands", "Need your approval"],
  ["Connection tools", "Auto or ask, per connection"],
  ["Idle sandboxes", "Stopped automatically"],
] as const;

export function AutonomySection() {
  return (
    <section className="lb-section" id="capabilities">
      <div className="lb-col">
        <SectionHead
          title={["Autonomy is a dial.", "You set it per pipeline."]}
          body={
            <>
              Open any run call by call: model calls, tool calls, diffs,
              approvals, tokens, and cost.{" "}
              <b>
                The code that enforces your gates is open, so read it before
                you trust it.
              </b>
            </>
          }
          link={{ label: "Follow one run", href: "/how-it-works" }}
        />
        <div id="run-trace">
          <TraceFrame />
        </div>
        <div className="lb-features">
          {FEATURES.map(({ title, body, icon }) => (
            <div className="lb-feature" key={title}>
              <h3 className="lb-h-card">
                <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
                  {icon}
                </svg>
                {title}
              </h3>
              <p className="lb-body">{body}</p>
            </div>
          ))}
        </div>
        <div className="lb-grid-3 lb-kept">
          <article className="lb-card lb-card-text">
            <h3 className="lb-h-card">Your gates hold at every step</h3>
            <p className="lb-body">
              Control checks each tool call against policy before it runs.
              Your repository rules still decide what can ship.
            </p>
            <dl className="lb-policies">
              {RUN_POLICIES.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </article>
          <article className="lb-card lb-card-text">
            <h3 className="lb-h-card">Your tools ride along</h3>
            <p className="lb-body">
              Connect MCP servers and REST APIs to a pipeline: Linear, Notion,
              Sentry, Supabase, Zapier, Browserbase, and your own.
            </p>
          </article>
          <article className="lb-card lb-card-text">
            <h3 className="lb-h-card">Give your company shared control</h3>
            <p className="lb-body">
              Owners and admins manage the workspace. They set roles, billing,
              and capacity. Business and Enterprise use custom terms.
            </p>
            <ul className="lb-roles">
              <li>Owner</li>
              <li>Admin</li>
              <li>Developer</li>
              <li>Viewer</li>
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}
