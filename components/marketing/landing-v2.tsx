import {
  MpxHeader,
} from "@/components/marketing/mpx-chrome";
import { MpxFooter } from "./mpx-chrome-footer";

import {
  EnterpriseSection,
  GatesSection,
  HarnessesSection,
  HeroSection,
  MaintainSection,
  PlatformSection,
  ProofSection,
} from "./landing-v2/index";

import "./landing-v2.css";

/* ── page ─────────────────────────────────────────────────────── */

export function MarketingLandingPage() {
  return (
    <div className="mpx-landing">
      <MpxHeader />

      <main>
        <HeroSection />

        <ProofSection />

        <PlatformSection />

        <MaintainSection />

        <GatesSection />

        <HarnessesSection />

        <EnterpriseSection />
      </main>

      <MpxFooter />
    </div>
  );
}
