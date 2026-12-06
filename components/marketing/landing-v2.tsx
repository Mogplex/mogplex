import {
  MpxHeader,
} from "@/components/marketing/mpx-chrome";
import { MpxFooter } from "./mpx-chrome-footer";

import {
  AutonomySection,
  HarnessesSection,
  HeroSection,
  MaintainSection,
  PlatformSection,
  ProofSection,
  StartSection,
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

        <AutonomySection />

        <HarnessesSection />

        <StartSection />
      </main>

      <MpxFooter />
    </div>
  );
}
