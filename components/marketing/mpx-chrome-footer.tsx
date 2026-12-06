import Link from "next/link";

import { MogplexLockup } from "@/components/brand/mogplex-lockup";

import { GITHUB_URL, SELF_HOSTING_URL } from "./mpx-chrome-constants";
import { ThemeMenu } from "./mpx-theme-menu";
export { ThemeMenu } from "./mpx-theme-menu";

/** Board footer: brand column plus four link columns, then the legal bar. */
export function MpxFooter() {
  return (
    <footer className="mkt-footer">
      <div className="mkt-footer-col">
        <div className="mkt-footer-grid">
          <div>
            <Link href="/" className="mkt-footer-brand" aria-label="Mogplex home">
              <MogplexLockup aria-hidden />
            </Link>
            <p className="mkt-footer-tag">
              The open-source agent foundry. Build and maintain software with
              agents you can read.
            </p>
          </div>
          <nav aria-label="Footer navigation" className="mkt-footer-links">
            <div>
              <h2>Platform</h2>
              <Link href="/#orchestrator">Control</Link>
              <Link href="/workflows">Automations</Link>
              <Link href="/how-it-works">How it works</Link>
              <Link href="/#harnesses">Harnesses</Link>
              <a href="https://docs.mogplex.com">CLI</a>
            </div>
            <div>
              <h2>Open source</h2>
              <a href={GITHUB_URL}>GitHub</a>
              <a href={SELF_HOSTING_URL} target="_blank" rel="noopener noreferrer">
                Self-hosting
              </a>
              <a href={`${GITHUB_URL}/security/policy`}>Security</a>
              <a href={`${GITHUB_URL}/blob/main/LICENSE`}>License</a>
            </div>
            <div>
              <h2>Developers</h2>
              <a href="https://docs.mogplex.com">Docs</a>
              <a href="https://docs.mogplex.com/quickstart">Quickstart</a>
              <a href={`${GITHUB_URL}/releases`}>Changelog</a>
              <Link href="/conduct">Code of conduct</Link>
            </div>
            <div>
              <h2>Company</h2>
              <Link href="/company">About</Link>
              <Link href="/pricing">Pricing</Link>
              <Link href="/faq">FAQ</Link>
              <Link href="/terms">Terms</Link>
              <Link href="/privacy">Privacy</Link>
            </div>
          </nav>
        </div>
        <div className="mkt-footer-bottom">
          <p>&copy; {new Date().getFullYear()} Mogplex, Inc.</p>
          <div>
            <span className="mkt-footer-license">Apache-2.0, public source</span>
            <ThemeMenu />
          </div>
        </div>
      </div>
    </footer>
  );
}
