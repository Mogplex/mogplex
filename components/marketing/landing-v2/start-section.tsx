/* The board's closing call to action: the two-column head with the body and
   two 40px pills. The enterprise contact and the four "start here" facts
   below it are kept from the previous landing until the keep-or-drop
   decision on them (HOME-12). */

import Link from "next/link";

import {
  GITHUB_URL,
  SELF_HOSTING_URL,
} from "@/components/marketing/mpx-chrome-constants";

import "../landing-sections.css";
import "../landing-trace.css";

const FACTS = [
  ["Price", "Individual plans from $20"],
  ["Capacity", "Three visible limits"],
  ["Platform", "github.com/mogplex/mogplex"],
  ["Docs", "docs.mogplex.com/quickstart"],
] as const;

export function StartSection() {
  return (
    <section className="lb-section lb-cta" id="start">
      <div className="lb-col">
        <div className="lb-section-head">
          <h2 className="lb-h2">
            Read it before
            <br /> you run it.
          </h2>
          <div>
            <p className="lb-body">
              Code that authenticates against your repositories should be
              readable first. <b>Mogplex is Apache-2.0 on GitHub.</b>{" "}
              <a
                href={SELF_HOSTING_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Self-host it
              </a>, or start on the
              hosted plan from $20 a month.
            </p>
            <p className="lb-body">
              Want shared company control or custom terms? Email{" "}
              <a href="mailto:enterprise@mogplex.com">enterprise@mogplex.com</a>
              .
            </p>
            <div className="lb-actions">
              <Link className="mpx-button is-primary" href="/signup">
                Start now
              </Link>
              <a
                className="mpx-button"
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer noopener"
              >
                Read the code
              </a>
            </div>
          </div>
        </div>
        <dl className="lb-facts">
          {FACTS.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
