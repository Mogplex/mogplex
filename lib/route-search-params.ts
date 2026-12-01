/** A resolved Next.js page `searchParams` record. */
export type RouteSearchParams = Record<string, string | string[] | undefined>;

/** Serializes page `searchParams`, keeping repeated keys, for redirects. */
export function toUrlSearchParams(
  searchParams: RouteSearchParams = {}
): URLSearchParams {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (Array.isArray(value)) {
      for (const item of value) query.append(key, item);
    } else if (value !== undefined) {
      query.set(key, value);
    }
  }
  return query;
}
