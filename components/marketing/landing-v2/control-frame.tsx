/* The landing hero's product frame: Mogplex Control mid-run, drawn from the
   landing board (board-sources/preview/landing.html, `.frame--hero`). It is a
   static picture of the new app UI, so every class is `lb-` prefixed and
   styled in landing-hero.css on the landing tokens, in light and dark. */

import { ControlThread } from "./control-frame-thread";
import { StDone, StQueued, StRun } from "./control-frame-icons";

export function ControlFrame() {
  return (
    <div
      className="lb-frame lb-frame-hero"
      role="img"
      aria-label="Mogplex Control: a run that adds rate limiting to a public API"
      data-testid="landing-control-frame"
    >
      <div className="lb-view">
        <div className="lb-app">
          <Sidebar />
          <div className="lb-main">
            <div className="lb-toolbar">
              <div className="lb-crumb">
                <span>Control</span>
                <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
                  <path d="M6.5 4.5L10 8l-3.5 3.5" />
                </svg>
                <b>Rate limit public API</b>
              </div>
              <span className="lb-spacer"></span>
              <span className="lb-chip">
                <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
                  <circle cx="4.5" cy="3.75" r="1.5" />
                  <circle cx="4.5" cy="12.25" r="1.5" />
                  <circle cx="11.5" cy="5.5" r="1.5" />
                  <path d="M4.5 5.25v5.5M11.5 7c0 2.5-3 2.75-7 3.75" />
                </svg>
                feat/rate-limit
              </span>
              <span className="lb-chip">claude-opus-5-5</span>
              <span className="lb-btn lb-btn-secondary lb-btn-xs">Share</span>
            </div>{" "}
            <ControlThread />
          </div>
        </div>
      </div>
    </div>
  );
}

function Sidebar() {
  return (
    <aside className="lb-sidebar">
      <div className="lb-ws">
        <span className="lb-logo lb-mark-only lb-t3">
          <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
            <rect x="3" y="5" width="10" height="8" rx="2" />
            <path d="M8 2.5V5M6.25 9h.01M9.75 9h.01" />
          </svg>
        </span>
        <span className="lb-name">
          Acme{" "}
          <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
            <path d="M4.5 6.5L8 10l3.5-3.5" />
          </svg>
        </span>
        <span className="lb-tools">
          <span className="lb-icon-btn">
            <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
              <circle cx="7" cy="7" r="4.25" />
              <path d="M10.25 10.25L13.5 13.5" />
            </svg>
          </span>
          <span className="lb-icon-btn">
            <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
              <path d="M8.5 2.75H4.25a1.5 1.5 0 0 0-1.5 1.5v7.5a1.5 1.5 0 0 0 1.5 1.5h7.5a1.5 1.5 0 0 0 1.5-1.5V7.5M11.75 2.25l2 2L8.5 9.5 6 10l.5-2.5z" />
            </svg>
          </span>
        </span>
      </div>
      <span className="lb-nav-item">
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <path d="M2.5 9.5l1.5-5.5h8l1.5 5.5v3h-11zM2.5 9.5h3.25l.75 1.5h3l.75-1.5h3.25" />
        </svg>
        Inbox<span className="lb-count">3</span>
      </span>
      <span className="lb-nav-item" data-current>
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <path d="M3 4.5l3.5 3.5L3 11.5M8.5 12h4.5" />
        </svg>
        Control
      </span>
      <span className="lb-nav-item">
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <circle cx="4" cy="4" r="1.75" />
          <circle cx="12" cy="4" r="1.75" />
          <circle cx="8" cy="12" r="1.75" />
          <path d="M4 5.75v1a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-1M8 8.75v1.5" />
        </svg>
        Automations
      </span>
      <span className="lb-nav-item">
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <circle cx="8" cy="8" r="5.75" />
          <path d="M6.75 5.75l3.25 2.25-3.25 2.25z" />
        </svg>
        Runs
      </span>
      <span className="lb-nav-item">
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <circle cx="4.5" cy="3.75" r="1.5" />
          <circle cx="4.5" cy="12.25" r="1.5" />
          <circle cx="11.5" cy="12.25" r="1.5" />
          <path d="M4.5 5.25v5.5M11.5 10.75V6.5a2 2 0 0 0-2-2H7.5M9 3l-1.5 1.5L9 6" />
        </svg>
        PR review
      </span>
      <span className="lb-nav-item">
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <path d="M8 1.75l5.5 3v6.5L8 14.25l-5.5-3v-6.5zM2.5 4.75L8 7.75l5.5-3M8 7.75v6.5" />
        </svg>
        Sandboxes<span className="lb-count">2</span>
      </span>
      <div className="lb-group-label">
        Threads{" "}
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <path d="M4.5 6.5L8 10l3.5-3.5" />
        </svg>
      </div>
      <span className="lb-nav-item lb-t1">
        <StRun />
        Rate limit public API
      </span>
      <span className="lb-nav-item">
        <StDone />
        Fix flaky checkout e2e
      </span>
      <span className="lb-nav-item">
        <StDone />
        Bump Next to 16.4
      </span>
      <span className="lb-nav-item">
        <StQueued />
        Docs for auth v2
      </span>
      <div className="lb-group-label">
        Projects{" "}
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <path d="M4.5 6.5L8 10l3.5-3.5" />
        </svg>
      </div>
      <span className="lb-nav-item">
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <path d="M3.5 3A1.5 1.5 0 0 1 5 1.5h7.5v10H5A1.5 1.5 0 0 0 3.5 13zM3.5 13A1.5 1.5 0 0 0 5 14.5h7.5v-3" />
        </svg>
        acme/api
      </span>
      <span className="lb-nav-item">
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <path d="M3.5 3A1.5 1.5 0 0 1 5 1.5h7.5v10H5A1.5 1.5 0 0 0 3.5 13zM3.5 13A1.5 1.5 0 0 0 5 14.5h7.5v-3" />
        </svg>
        acme/web
      </span>
      <span className="lb-nav-item">
        <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
          <path d="M3.5 3A1.5 1.5 0 0 1 5 1.5h7.5v10H5A1.5 1.5 0 0 0 3.5 13zM3.5 13A1.5 1.5 0 0 0 5 14.5h7.5v-3" />
        </svg>
        acme/infra
      </span>
    </aside>
  );
}
