/* The Control thread and run panel inside the landing hero frame. */

import { StDone, StQueued, StRun } from "./control-frame-icons";

export function ControlThread() {
  return (
    <div className="lb-thread-wrap">
      <div className="lb-thread">
        <div className="lb-msg-user">
          Add rate limiting to the public API endpoints. Keep the existing tests
          green and open a PR against main.
        </div>
        <div className="lb-msg">
          Planned three tasks across acme/api and acme/web. Each worker gets its
          own worktree and sandbox.
        </div>
        <div className="lb-toolcalls">
          <div className="lb-tool">
            <StDone />
            <span className="lb-name">plan_mission</span>
            <span className="lb-arg">3 tasks · 2 repos · budget $25.00</span>
            <span className="lb-meta">1.2s</span>
          </div>
          <div className="lb-tool">
            <StDone />
            <span className="lb-name">read_file</span>
            <span className="lb-arg">api/src/routes/public.ts</span>
            <span className="lb-meta">0.1s</span>
          </div>
          <div className="lb-tool">
            <StDone />
            <span className="lb-name">edit_file</span>
            <span className="lb-arg">api/src/middleware/rate-limit.ts</span>
            <span className="lb-meta">
              <span className="lb-ok">+86</span> −0
            </span>
          </div>
          <div className="lb-tool">
            <StDone />
            <span className="lb-name">run_command</span>
            <span className="lb-arg">pnpm test --filter api</span>
            <span className="lb-meta">212 passed · 41s</span>
          </div>
          <div className="lb-tool">
            <StRun />
            <span className="lb-name">spawn_worker</span>
            <span className="lb-arg">acme/web · rate-limit error toast</span>
            <span className="lb-meta">14s</span>
          </div>
        </div>
        <div className="lb-msg">
          Tests pass in the sandbox. I will open a draft PR with the plan, the
          diff, and the test run once the web worker reports back.
        </div>
        <div className="lb-changes">
          <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
            <path d="M9 1.75H4.25a1.5 1.5 0 0 0-1.5 1.5v9.5a1.5 1.5 0 0 0 1.5 1.5h7.5a1.5 1.5 0 0 0 1.5-1.5V6zM9 1.75V6h4.25" />
          </svg>
          <span className="lb-t1">3 files changed</span>
          <span className="lb-num">
            <span className="lb-ok">+142</span>{" "}
            <span className="lb-bad">−18</span>
          </span>
          <span className="lb-spacer"></span>
          <span className="lb-btn lb-btn-ghost lb-btn-xs">View diff</span>
          <span className="lb-btn lb-btn-secondary lb-btn-xs">Commit</span>
          <span className="lb-btn lb-btn-primary lb-btn-xs">Open PR</span>
        </div>
        <div className="lb-composer">
          <div className="lb-ph">
            Ask Mogplex to change, test, or ship something
          </div>
          <div className="lb-bar">
            <span className="lb-icon-btn">
              <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
                <path d="M8 3.5v9M3.5 8h9" />
              </svg>
            </span>
            <span className="lb-chip">Mogplex native</span>
            <span className="lb-chip">Budget $25.00</span>
            <span className="lb-spacer"></span>
            <span className="lb-send">
              <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
                <path d="M8 13V3.5M4 7.5l4-4 4 4" />
              </svg>
            </span>
          </div>
        </div>
      </div>
      <aside className="lb-side-panel">
        <div className="lb-sec-label">
          <span className="lb-mono">RUN 4821</span>
          <span className="lb-chip">
            <StRun />
            Running
          </span>
        </div>
        <div className="lb-head">Add rate limiting to public API</div>
        <dl className="lb-props">
          <dt>Harness</dt>
          <dd>Mogplex native</dd>
          <dt>Sandbox</dt>
          <dd>
            <span className="lb-mono">vm-7f3a</span>
            {"\u00a0"}us-east-1
          </dd>
          <dt>Elapsed</dt>
          <dd className="lb-num">4m 12s</dd>
          <dt>Spend</dt>
          <dd className="lb-num">
            $2.18 of $25.00{" "}
            <span className="lb-meter">
              <i style={{ width: "9%" }}></i>
            </span>
          </dd>
          <dt>Tokens</dt>
          <dd className="lb-num">84.2k</dd>
        </dl>
        <div>
          <div className="lb-sec-label" style={{ marginBottom: "4px" }}>
            <span>Workers</span>
            <span>2 of 5 done</span>
          </div>
          <div className="lb-runs">
            <div className="lb-run">
              <StDone />
              <span className="lb-what">Planner</span>
              <span></span>
              <span className="lb-num">1.2s</span>
            </div>
            <div className="lb-run">
              <StDone />
              <span className="lb-what">Implement · acme/api</span>
              <span></span>
              <span className="lb-num">2m 48s</span>
            </div>
            <div className="lb-run">
              <StRun />
              <span className="lb-what">Error toast · acme/web</span>
              <span></span>
              <span className="lb-num">14s</span>
            </div>
            <div className="lb-run">
              <StQueued />
              <span className="lb-what">Security review</span>
              <span></span>
              <span className="lb-num">–</span>
            </div>
            <div className="lb-run">
              <StQueued />
              <span className="lb-what">Code quality review</span>
              <span></span>
              <span className="lb-num">–</span>
            </div>
          </div>
        </div>
        <div>
          <div className="lb-sec-label" style={{ marginBottom: "4px" }}>
            <span>Gates</span>
            <span>main</span>
          </div>
          <div className="lb-runs">
            <div className="lb-run">
              <StDone />
              <span className="lb-what">lint</span>
              <span></span>
              <span className="lb-num">12s</span>
            </div>
            <div className="lb-run">
              <StDone />
              <span className="lb-what">build</span>
              <span></span>
              <span className="lb-num">1m 03s</span>
            </div>
            <div className="lb-run">
              <StQueued />
              <span className="lb-what">Required review</span>
              <span></span>
              <span className="lb-num">waiting</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
