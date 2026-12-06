import { BrandLogo, type BrandLogoId } from "../brand-logos";

/* The board's proof band: the tools Mogplex runs with, as each product's own
   monochrome mark and name between two hairlines. */
const TOOLS: { name: string; logo: BrandLogoId }[] = [
  { name: "Claude Code", logo: "claude" },
  { name: "Codex", logo: "openai" },
  { name: "GitHub", logo: "github" },
  { name: "Slack", logo: "slack" },
  { name: "Linear", logo: "linear" },
  { name: "Vercel", logo: "vercel" },
  { name: "AI Gateway", logo: "vercel" },
  { name: "Neon", logo: "neon" },
];

export function ProofSection() {
  return (
    <section className="lb-proof" aria-label="Integrations">
      <div className="lb-col">
        <p className="lb-lead">
          Works with the tools
          <br /> <b>you already run</b>
        </p>
        <ul className="lb-logos">
          {TOOLS.map(({ name, logo }) => (
            <li key={name}>
              <BrandLogo logo={logo} className="lb-brand" />
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
