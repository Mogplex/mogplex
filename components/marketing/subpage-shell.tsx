"use client";

/* Shared chrome for marketing subpages (/pricing, /workflows,
   /how-it-works, /faq, /company). Reuses the landing header and footer from
   mpx-chrome so the subpages can never drift from the landing; page content
   is passed as server-rendered children and styled by subpage.css. */

import Link from "next/link";

import {
  GITHUB_URL,
  MpxFooter,
  MpxHeader,
} from "@/components/marketing/mpx-chrome";

import "./landing-v2.css";
import "./subpage.css";

/** Closing call to action: the board's two-column CTA section. */
type CloseCta = {
  title: [string, string];
  body: React.ReactNode;
};

export function MarketingSubpageShell({
  close,
  children,
}: {
  close: CloseCta;
  children: React.ReactNode;
}) {
  return (
    <div className="mpx-landing mpx-sub">
      <MpxHeader />

      <main>
        {children}

        <section className="mpx-sub-close" aria-label="Get started">
          <h2>
            {close.title[0]}
            <br />
            {close.title[1]}
          </h2>
          <div>
            <p className="mpx-sub-close-body">{close.body}</p>
            <div className="mpx-sub-close-actions">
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
        </section>
      </main>

      <MpxFooter />
    </div>
  );
}
