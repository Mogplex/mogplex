/* "One control surface for every repository": the board's platform section,
   three cards that each crop a slice of the app (worktrees, run costs, the
   gates on main). */

import { StDone, StQueued, StRun } from "./control-frame-icons";
import { SectionHead } from "./section-head";

const RUN_COSTS = [
  { run: "Rate limit public API", tokens: "84.2k", cost: "$2.18", running: true },
  { run: "Fix flaky checkout e2e", tokens: "31.0k", cost: "$0.74", running: false },
  { run: "PR review · acme/api#4821", tokens: "18.9k", cost: "$0.30", running: false },
  { run: "Bump Next to 16.4", tokens: "9.4k", cost: "$0.12", running: false },
] as const;

export function PlatformSection() {
  return (
    <section className="lb-section" id="orchestrator">
      <div className="lb-col">
        <SectionHead
          title={["One control surface", "for every repository"]}
          body={
            <>
              Say what you want in plain words.{" "}
              <b>
                The orchestrator plans the work, spawns agents in their own
                worktrees, and stops at your gates.
              </b>{" "}
              You get pull requests back, not chat logs.
            </>
          }
          link={{ label: "Learn more", href: "/how-it-works" }}
        />
        <div className="lb-grid-3">
          <article className="lb-card">
            <div className="lb-crop" aria-hidden>
              <div className="lb-ui">
                <div className="lb-ui-head">
                  Worktrees <span className="lb-t4">5</span>
                </div>
                <div className="lb-ui-row lb-g-wt">
                  <StRun />
                  <span className="lb-main-t lb-mono">feat/rate-limit</span>
                  <span className="lb-sub">
                    <span className="lb-ok">+142</span> −18
                  </span>
                  <span className="lb-sub lb-mono">vm-7f3a</span>
                </div>
                <div className="lb-ui-row lb-g-wt">
                  <StDone />
                  <span className="lb-main-t lb-mono">fix/flaky-checkout</span>
                  <span className="lb-sub">
                    <span className="lb-ok">+12</span> −3
                  </span>
                  <span className="lb-sub lb-mono">vm-21c0</span>
                </div>
                <div className="lb-ui-row lb-g-wt">
                  <StRun />
                  <span className="lb-main-t lb-mono">
                    feat/rate-limit-toast
                  </span>
                  <span className="lb-sub">
                    <span className="lb-ok">+31</span> −4
                  </span>
                  <span className="lb-sub lb-mono">vm-9b12</span>
                </div>
                <div className="lb-ui-row lb-g-wt">
                  <StQueued />
                  <span className="lb-main-t lb-mono">chore/deps-december</span>
                  <span className="lb-sub">queued</span>
                  <span className="lb-sub lb-mono">–</span>
                </div>
                <div className="lb-ui-row lb-g-wt">
                  <StDone />
                  <span className="lb-main-t lb-mono">docs/auth-v2</span>
                  <span className="lb-sub">merged</span>
                  <span className="lb-sub lb-mono">vm-4e07</span>
                </div>
              </div>
            </div>
            <h3 className="lb-h-card">Parallel worktrees</h3>
            <p className="lb-body">
              Each worker gets its own worktree. Tasks fan out in parallel and
              never touch each other's files.
            </p>
          </article>
          <article className="lb-card">
            <div className="lb-crop" aria-hidden>
              <div className="lb-ui">
                <div className="lb-ui-head">
                  Run cost <span className="lb-t4">Last 7 days</span>
                </div>
                {RUN_COSTS.map(({ run, tokens, cost, running }) => (
                  <div className="lb-ui-row lb-g-cost" key={run}>
                    {running ? <StRun /> : <StDone />}
                    <span className="lb-main-t">{run}</span>
                    <span className="lb-sub">{tokens}</span>
                    <span className="lb-sub lb-t1">{cost}</span>
                  </div>
                ))}
                <div
                  className="lb-ui-row lb-g-cost"
                  style={{ borderTop: "1px solid var(--line)" }}
                >
                  <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
                    <circle cx="4" cy="4" r="1.75" />
                    <circle cx="12" cy="4" r="1.75" />
                    <circle cx="8" cy="12" r="1.75" />
                    <path d="M4 5.75v1a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-1M8 8.75v1.5" />
                  </svg>
                  <span className="lb-main-t">Dependabot review · 7 runs</span>
                  <span className="lb-sub">212k tokens</span>
                  <span className="lb-sub lb-t1">$2.17</span>
                </div>
              </div>
            </div>
            <h3 className="lb-h-card">Cost on every run</h3>
            <p className="lb-body">
              Every run and automation shows its tokens and dollars, so you see
              what a pipeline costs before you scale it.
            </p>
          </article>
          <article className="lb-card">
            <div className="lb-crop" aria-hidden>
              <div className="lb-ui">
                <div className="lb-ui-head">Gates on main</div>
                <div className="lb-ui-row lb-g-kv">
                  <StDone />
                  <span className="lb-t3">Required checks</span>
                  <span className="lb-t1">lint · build · e2e</span>
                </div>
                <div className="lb-ui-row lb-g-kv">
                  <StQueued />
                  <span className="lb-t3">Required review</span>
                  <span className="lb-t1">Waiting for CODEOWNERS</span>
                </div>
                <div className="lb-ui-row lb-g-kv">
                  <StDone />
                  <span className="lb-t3">Branch protection</span>
                  <span className="lb-t1">main, release/*</span>
                </div>
                <div className="lb-ui-row lb-g-kv">
                  <StDone />
                  <span className="lb-t3">Merge consent</span>
                  <span className="lb-t1">Others' PRs need review</span>
                </div>
                <div className="lb-ui-row lb-g-kv">
                  <StDone />
                  <span className="lb-t3">Commit signing</span>
                  <span className="lb-t1">SSH-signed commits</span>
                </div>
              </div>
            </div>
            <h3 className="lb-h-card">Your gates decide what ships</h3>
            <p className="lb-body">
              Branch protections, required checks, and reviews apply to every
              run. Mogplex cannot bypass them.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
