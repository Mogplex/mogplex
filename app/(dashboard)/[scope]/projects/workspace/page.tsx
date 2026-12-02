import { redirect } from "next/navigation";
import {
  buildLegacyWorkspaceRedirect,
  isLegacyWorkspaceEnabled,
} from "@/lib/legacy-workspace";
import type { RouteSearchParams } from "@/lib/route-search-params";
import { LegacyWorkspacePage } from "./_components/legacy-workspace-page";

export default async function WorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ scope: string }>;
  searchParams: Promise<RouteSearchParams>;
}) {
  if (isLegacyWorkspaceEnabled()) return <LegacyWorkspacePage />;
  const [{ scope }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  redirect(buildLegacyWorkspaceRedirect(scope, resolvedSearchParams));
}
