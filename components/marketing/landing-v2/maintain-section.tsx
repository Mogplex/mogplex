/* "Shipping is half the job": the board's maintenance section, three cards
   cropping a PR review, the automations list and a Slack thread. */

import { StDone, StFail, StRun } from "./control-frame-icons";
import { SectionHead } from "./section-head";

export function MaintainSection() {
  return (
    <section className="lb-section" id="build-maintain">
      <div className="lb-col">
        <SectionHead
          title={["Shipping is", "half the job"]}
          body={
            <>
              Software rots the day it ships. Dependencies age, CI breaks, and
              docs drift. <b>Mogplex runs the maintenance too:</b> a review on
              every pull request, automations on a trigger, and fixes you can
              ask for in Slack.
            </>
          }
          link={{ label: "See the starter pipelines", href: "/workflows" }}
        />
        <div className="lb-grid-3">
          <article className="lb-card">
            <div className="lb-crop" aria-hidden>
              <div className="lb-ui">
                <div className="lb-ui-head">
                  <span className="lb-mono lb-t3">acme/api#4821</span> Add rate
                  limiting
                </div>
                <div className="lb-ui-row lb-g-wt">
                  <StDone />
                  <span className="lb-main-t">Mogplex PR Review</span>
                  <span className="lb-sub">2 suggestions</span>
                  <span className="lb-sub">2m</span>
                </div>
                <div className="lb-finding">
                  <span className="lb-mono">
                    src/middleware/rate-limit.ts:42
                  </span>
                  <p>
                    Counters reset on deploy. Store them in Redis so limits
                    survive a restart.
                  </p>
                </div>
                <div className="lb-ui-row lb-g-wt">
                  <StDone />
                  <span className="lb-main-t">lint</span>
                  <span className="lb-sub">passed</span>
                  <span className="lb-sub">12s</span>
                </div>
                <div className="lb-ui-row lb-g-wt">
                  <StDone />
                  <span className="lb-main-t">build</span>
                  <span className="lb-sub">passed</span>
                  <span className="lb-sub">1m</span>
                </div>
                <div className="lb-ui-row lb-g-wt">
                  <StRun />
                  <span className="lb-main-t">e2e</span>
                  <span className="lb-sub">3 of 5</span>
                  <span className="lb-sub">4m</span>
                </div>
              </div>
            </div>
            <h3 className="lb-h-card">Review on every pull request</h3>
            <p className="lb-body">
              Findings are anchored to lines. When you push a fix, the review
              checks only what changed.
            </p>
          </article>
          <article className="lb-card">
            <div className="lb-crop" aria-hidden>
              <div className="lb-ui">
                <div className="lb-ui-head">
                  Automations <span className="lb-t4">9</span>
                </div>
                <div className="lb-ui-row lb-g-auto">
                  <StDone />
                  <span className="lb-main-t">Dependabot review</span>
                  <span className="lb-sub">98%</span>
                  <span className="lb-sub lb-t1">$0.31</span>
                  <svg className="lb-spark" viewBox="0 0 64 20" aria-hidden>
                    <polyline points="0,18 10.7,11.6 21.3,14.8 32,8.4 42.7,11.6 53.3,2 64,5.2" />
                    <circle className="lb-last" cx="64" cy="5.2" r="1.75" />
                  </svg>
                </div>
                <div className="lb-ui-row lb-g-auto">
                  <StFail />
                  <span className="lb-main-t">Flaky-test triage</span>
                  <span className="lb-sub">71%</span>
                  <span className="lb-sub lb-t1">$0.42</span>
                  <svg className="lb-spark" viewBox="0 0 64 20" aria-hidden>
                    <polyline points="0,5.2 10.7,2 21.3,5.2 32,2 42.7,8.4 53.3,14.8 64,18" />
                    <circle cx="53.3" cy="14.8" r="2" />
                    <circle cx="64" cy="18" r="2" />
                  </svg>
                </div>
                <div className="lb-ui-row lb-g-auto">
                  <StRun />
                  <span className="lb-main-t">PR review</span>
                  <span className="lb-sub">99%</span>
                  <span className="lb-sub lb-t1">$0.30</span>
                  <svg className="lb-spark" viewBox="0 0 64 20" aria-hidden>
                    <polyline points="0,14.8 10.7,11.6 21.3,18 32,8.4 42.7,5.2 53.3,11.6 64,2" />
                    <circle className="lb-last" cx="64" cy="2" r="1.75" />
                  </svg>
                </div>
                <div className="lb-ui-row lb-g-auto">
                  <StDone />
                  <span className="lb-main-t">Docs drift</span>
                  <span className="lb-sub">100%</span>
                  <span className="lb-sub lb-t1">$0.12</span>
                  <svg className="lb-spark" viewBox="0 0 64 20" aria-hidden>
                    <polyline points="0,18 10.7,10 21.3,18 32,2 42.7,10 53.3,10 64,2" />
                    <circle className="lb-last" cx="64" cy="2" r="1.75" />
                  </svg>
                </div>
                <div className="lb-ui-row lb-g-auto">
                  <StDone />
                  <span className="lb-main-t">Issue labeler</span>
                  <span className="lb-sub">100%</span>
                  <span className="lb-sub lb-t1">$0.01</span>
                  <svg className="lb-spark" viewBox="0 0 64 20" aria-hidden>
                    <polyline points="0,18 10.7,10 21.3,14 32,14 42.7,6 53.3,10 64,2" />
                    <circle className="lb-last" cx="64" cy="2" r="1.75" />
                  </svg>
                </div>
              </div>
            </div>
            <h3 className="lb-h-card">Automations on a trigger</h3>
            <p className="lb-body">
              Schedules, webhooks, and API calls start pipelines while you
              sleep. Every run shows what it cost.
            </p>
          </article>
          <article className="lb-card">
            <div className="lb-crop" aria-hidden>
              <div className="lb-ui">
                <div className="lb-ui-head">
                  <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
                    <path d="M6 2.5L4.75 13.5M11.25 2.5L10 13.5M2.75 6h11M2.25 10.25h11" />
                  </svg>
                  eng-api
                </div>
                <div className="lb-slack-msg">
                  <span className="lb-avatar">PS</span>
                  <div>
                    <div className="lb-who">
                      Priya Shah<span>10:12</span>
                    </div>
                    <p>
                      @mogplex /search got slow after Friday's deploy. Can you
                      find it?
                    </p>
                  </div>
                </div>
                <div className="lb-slack-msg">
                  <span className="lb-avatar">
                    <span className="lb-logo lb-t2">
                      <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
                        <rect x="3" y="5" width="10" height="8" rx="2" />
                        <path d="M8 2.5V5M6.25 9h.01M9.75 9h.01" />
                      </svg>
                    </span>
                  </span>
                  <div>
                    <div className="lb-who">
                      Mogplex<span>10:19</span>
                    </div>
                    <p>
                      Found an N+1 in search/rank.ts. Opened a fix with a
                      regression test. CI is green.
                    </p>
                  </div>
                </div>
                <div className="lb-attach">
                  <StDone />
                  <span className="lb-t1">acme/api#4830</span>
                  <span className="lb-t3">Batch rank lookups</span>
                  <span className="lb-spacer"></span>
                  <span className="lb-sub">
                    <span className="lb-ok">+38</span> −12
                  </span>
                </div>
              </div>
            </div>
            <h3 className="lb-h-card">Ask in Slack</h3>
            <p className="lb-body">
              Mention @mogplex in a thread. The fix comes back as a pull request
              in the same thread.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
