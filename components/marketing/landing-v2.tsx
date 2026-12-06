import {
  MpxHeader,
} from "@/components/marketing/mpx-chrome";
import { MpxFooter } from "./mpx-chrome-footer";

import {
  BuildMaintainSection,
  EnterpriseSection,
  GatesSection,
  HarnessesSection,
  HeroSection,
  OrchestratorSection,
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

        <OrchestratorSection />

        <BuildMaintainSection />

        <GatesSection />

        <HarnessesSection />

        <EnterpriseSection />
      </main>

      <MpxFooter />
    </div>
  );
}
