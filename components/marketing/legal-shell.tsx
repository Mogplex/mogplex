import type { ReactNode } from "react";

import { MpxFooter, MpxHeader } from "@/components/marketing/mpx-chrome";

import "./landing-v2.css";
import "./legal.css";

/**
 * Marketing chrome for the legal documents (/terms, /privacy, /conduct): the
 * landing header and footer around a 624px prose column. The documents pass
 * plain headings, paragraphs and lists; legal.css styles them.
 */
export function LegalShell({ children }: { children: ReactNode }) {
  return (
    <div className="mpx-landing mpx-legal">
      <MpxHeader />
      <main>
        <article className="legal-prose">{children}</article>
      </main>
      <MpxFooter />
    </div>
  );
}
