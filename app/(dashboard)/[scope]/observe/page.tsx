import { redirect } from "next/navigation";
import {
  type RouteSearchParams,
  toUrlSearchParams,
} from "@/lib/route-search-params";
import { scopedHref } from "@/lib/scoped-href";

type Params = { scope: string };

export default async function ObservePage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<RouteSearchParams>;
}) {
  const [{ scope }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  const query = toUrlSearchParams(resolvedSearchParams).toString();
  redirect(scopedHref(scope, query ? `/observability?${query}` : "/observability"));
}
