import type { ReactNode } from "react";

/** Small mono label above a section heading. */
export function Eyebrow({
  children,
  large = false,
}: {
  children: ReactNode;
  large?: boolean;
}) {
  return (
    <p className={large ? "mpx-eyebrow is-lg" : "mpx-eyebrow"}>{children}</p>
  );
}
