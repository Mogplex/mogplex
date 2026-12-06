import type { ReactNode } from "react";

/* The board's proof band: the tools Mogplex runs with, as plain line icons
   and names between two hairlines. */
const TOOLS: { name: string; icon: ReactNode }[] = [
  {
    name: "Claude Code",
    icon: <path d="M8 2v12M2 8h12M3.75 3.75l8.5 8.5M12.25 3.75l-8.5 8.5" />,
  },
  {
    name: "Codex",
    icon: <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" />,
  },
  {
    name: "GitHub",
    icon: (
      <>
        <circle cx="4.5" cy="3.75" r="1.5" />
        <circle cx="4.5" cy="12.25" r="1.5" />
        <circle cx="11.5" cy="5.5" r="1.5" />
        <path d="M4.5 5.25v5.5M11.5 7c0 2.5-3 2.75-7 3.75" />
      </>
    ),
  },
  {
    name: "Slack",
    icon: (
      <path d="M6 2.5L4.75 13.5M11.25 2.5L10 13.5M2.75 6h11M2.25 10.25h11" />
    ),
  },
  {
    name: "Linear",
    icon: (
      <>
        <circle cx="8" cy="8" r="5.75" />
        <path d="M3.5 9.75l2.75 2.75M2.75 6.75l6.5 6.5M4.25 4.25l7.5 7.5" />
      </>
    ),
  },
  {
    name: "Vercel",
    icon: <path d="M8 2.5l6 10.5H2z" fill="currentColor" stroke="none" />,
  },
  {
    name: "AI Gateway",
    icon: <path d="M8 2l6 3-6 3-6-3zM2 8l6 3 6-3M2 11l6 3 6-3" />,
  },
  {
    name: "Neon",
    icon: (
      <>
        <ellipse cx="8" cy="4" rx="5" ry="2" />
        <path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2" />
      </>
    ),
  },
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
          {TOOLS.map(({ name, icon }) => (
            <li key={name}>
              <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
                {icon}
              </svg>
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
