/* The landing board's trace frame (`.frame--trace`): run 4821 opened call
   by call as a waterfall, with the selected tool call's detail beside it.
   A static picture of the app's run view, styled in landing-trace.css. */

import { StDone } from "./control-frame-icons";

import "../landing-trace.css";

export function TraceFrame() {
  return (
    <div
      className="lb-frame lb-frame-trace"
      role="img"
      aria-label="Trace of run 4821: every model and tool call with its time"
      data-testid="landing-trace-frame"
    >
      <div className="lb-view">
        <div className="lb-toolbar">
          <div className="lb-crumb">
            <span>Runs</span>
            <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
              <path d="M6.5 4.5L10 8l-3.5 3.5" />
            </svg>
            <b>4821 · Add rate limiting to public API</b>
          </div>
          <span className="lb-spacer"></span>
          <span className="lb-chip">
            <StDone />
            Completed
          </span>
          <span className="lb-chip lb-num">4m 12s</span>
          <span className="lb-chip lb-num">$2.18</span>
          <span className="lb-chip lb-num">84.2k tokens</span>
        </div>
        <div className="lb-trace">
          <div className="lb-wf">
            <div className="lb-wf-head">
              <span>Span</span>
              <span className="lb-ticks">
                <span>0s</span>
                <span>1m</span>
                <span>2m</span>
                <span>3m</span>
                <span>4m</span>
              </span>
              <span className="lb-right">Time</span>
            </div>
            <div className="lb-wf-row">
              <span className="lb-wf-name">
                <StDone />
                <span className="lb-n">run 4821</span>
              </span>
              <span className="lb-track">
                <i className="lb-root" style={{ left: "0", width: "100%" }}></i>
              </span>
              <span className="lb-dur">4m 12s</span>
            </div>
            <div className="lb-wf-row">
              <span className="lb-wf-name lb-in1">
                <StDone />
                <span className="lb-n">plan_mission</span>
                <span className="lb-m">opus-5-5</span>
              </span>
              <span className="lb-track">
                <i style={{ left: "0", width: "2%" }}></i>
              </span>
              <span className="lb-dur">1.2s</span>
            </div>
            <div className="lb-wf-row">
              <span className="lb-wf-name lb-in1">
                <StDone />
                <span className="lb-n">worker · implement</span>
                <span className="lb-m">acme/api</span>
              </span>
              <span className="lb-track">
                <i style={{ left: "2%", width: "66%" }}></i>
              </span>
              <span className="lb-dur">2m 48s</span>
            </div>
            <div className="lb-wf-row">
              <span className="lb-wf-name lb-in2">
                <StDone />
                <span className="lb-n">edit_file</span>
                <span className="lb-m">rate-limit.ts</span>
              </span>
              <span className="lb-track">
                <i style={{ left: "6%", width: "22%" }}></i>
              </span>
              <span className="lb-dur">55s</span>
            </div>
            <div className="lb-wf-row" data-selected>
              <span className="lb-wf-name lb-in2">
                <StDone />
                <span className="lb-n">run_command</span>
                <span className="lb-m">pnpm test</span>
              </span>
              <span className="lb-track">
                <i style={{ left: "30%", width: "16%" }}></i>
              </span>
              <span className="lb-dur">41.2s</span>
            </div>
            <div className="lb-wf-row">
              <span className="lb-wf-name lb-in1">
                <StDone />
                <span className="lb-n">worker · error toast</span>
                <span className="lb-m">acme/web</span>
              </span>
              <span className="lb-track">
                <i style={{ left: "3%", width: "48%" }}></i>
              </span>
              <span className="lb-dur">2m 01s</span>
            </div>
            <div className="lb-wf-row">
              <span className="lb-wf-name lb-in1">
                <StDone />
                <span className="lb-n">review · security</span>
                <span className="lb-m">sonnet-5</span>
              </span>
              <span className="lb-track">
                <i style={{ left: "68%", width: "10%" }}></i>
              </span>
              <span className="lb-dur">25s</span>
            </div>
            <div className="lb-wf-row">
              <span className="lb-wf-name lb-in1">
                <StDone />
                <span className="lb-n">review · code quality</span>
                <span className="lb-m">sonnet-5</span>
              </span>
              <span className="lb-track">
                <i style={{ left: "68%", width: "13%" }}></i>
              </span>
              <span className="lb-dur">33s</span>
            </div>
            <div className="lb-wf-row">
              <span className="lb-wf-name lb-in1">
                <StDone />
                <span className="lb-n">open_pr</span>
                <span className="lb-m">acme/api#4821</span>
              </span>
              <span className="lb-track">
                <i style={{ left: "82%", width: "3%" }}></i>
              </span>
              <span className="lb-dur">6s</span>
            </div>
            <div className="lb-wf-row">
              <span className="lb-wf-name lb-in1">
                <StDone />
                <span className="lb-n">gate · required checks</span>
                <span className="lb-m">main</span>
              </span>
              <span className="lb-track">
                <i style={{ left: "85%", width: "15%" }}></i>
              </span>
              <span className="lb-dur">38s</span>
            </div>
          </div>
          <aside className="lb-detail">
            <div>
              <div className="lb-sec-label" style={{ marginBottom: "6px" }}>
                <span>Tool call</span>
                <span className="lb-chip">
                  <StDone />
                  Exit 0
                </span>
              </div>
              <div className="lb-t1" style={{ fontWeight: "500" }}>
                run_command
              </div>
            </div>
            <div className="lb-codebox">
              $ pnpm test --filter api
              <br />
              Test Files 38 passed (38)
              <br />
              Tests 212 passed (212)
              <br />
              Duration 41.2s
            </div>
            <dl className="lb-props">
              <dt>Worker</dt>
              <dd>implement · acme/api</dd>
              <dt>Sandbox</dt>
              <dd>
                <span className="lb-mono">vm-7f3a</span>
                {"\u00a0"}us-east-1
              </dd>
              <dt>Working dir</dt>
              <dd>
                <span className="lb-mono">/vercel/sandbox</span>
              </dd>
              <dt>Approval</dt>
              <dd>Not required by policy</dd>
              <dt>Cost</dt>
              <dd className="lb-num">$0.00 · no model tokens</dd>
            </dl>
          </aside>
        </div>
      </div>
    </div>
  );
}
