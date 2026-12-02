import { redirect } from "next/navigation"
import {
  buildAutomationsHref,
  type RouteSearchParams,
} from "@/lib/automations-route"

export default async function AssignmentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ scope: string }>
  searchParams: Promise<RouteSearchParams>
}) {
  const [{ scope }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ])
  redirect(buildAutomationsHref(scope, resolvedSearchParams, "assignments"))
}
