import Link from "next/link";

import { GITHUB_URL } from "@/components/marketing/mpx-chrome-constants";

import { ControlFrame } from "./control-frame";

import "../landing-hero.css";

/* The landing board's hero: a left-aligned two-line headline, the lead with
   its bold close beside the news link, two 40px pills, and the full-width
   Control frame showing the app as it ships. */
export function HeroSection() {
  return (
    <section className="lb-hero" id="top" data-testid="landing-hero">
      <div className="lb-col">
        <h1 className="lb-h1">
          The open-source agent foundry
          <br /> for software that ships
        </h1>
        <div className="lb-hero-row">
          <p className="lb-lead">
            Agents plan, build, test, and review your code. Each run is a
            sandbox you can watch, on a platform you can read.{" "}
            <b>Your gates decide what ships.</b>
          </p>
          <a className="lb-news" href={`${GITHUB_URL}/releases`}>
            <b>New</b> Incremental PR review
            <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
              <path d="M3 8h10M9 4l4 4-4 4" />
            </svg>
          </a>
        </div>
        <div className="lb-actions">
          <Link
            className="mpx-button is-primary"
            href="/signup"
            data-testid="landing-primary-cta"
          >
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
        <div id="run">
          <ControlFrame />
        </div>
      </div>
    </section>
  );
}
