import Link from "next/link";
import type { ReactNode } from "react";

import "../landing-sections.css";

/* The board's two-column section head: a 48px H2 on the left, the body and
   a "more" link on the right. */
export function SectionHead({
  title,
  body,
  link,
}: {
  title: [string, string];
  body: ReactNode;
  link: { label: string; href: string };
}) {
  return (
    <div className="lb-section-head">
      <h2 className="lb-h2">
        {title[0]}
        <br /> {title[1]}
      </h2>
      <div>
        <p className="lb-body">{body}</p>
        <Link className="lb-link-more" href={link.href}>
          {link.label}
          <svg className="lb-ic" viewBox="0 0 16 16" aria-hidden>
            <path d="M3 8h10M9 4l4 4-4 4" />
          </svg>
        </Link>
      </div>
    </div>
  );
}
