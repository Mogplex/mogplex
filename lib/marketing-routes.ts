/**
 * Public pages rendered on the landing design (components/marketing) rather
 * than the app palette. Each is a public subtree in lib/auth-route-policy.ts,
 * so anonymous visitors reach unknown paths under them; the 404 page keeps the
 * marketing chrome there and uses the notice template everywhere else.
 */
export const MARKETING_ROUTE_PATHS = [
  "/workflows",
  "/how-it-works",
  "/faq",
  "/pricing",
  "/company",
] as const;

/** Legal pages wear the marketing header and footer around a prose column. */
export const LEGAL_ROUTE_PATHS = ["/terms", "/privacy", "/conduct"] as const;

export function isMarketingPath(pathname: string): boolean {
  return [...MARKETING_ROUTE_PATHS, ...LEGAL_ROUTE_PATHS].some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}
