"use client"

import { useParams } from "next/navigation"
import type { ReactNode } from "react"
import useSWR from "swr"
import { useAgents } from "@/hooks/use-agents"
import { PageHead } from "@/components/kit/page-head"
import { SubNav } from "@/components/kit/subnav"
import { scopedHref } from "@/lib/scoped-href"

const SECTIONS = [
  { id: "roster", subpath: "/agents/roster", label: "Roster" },
  { id: "skills", subpath: "/agents/skills", label: "Skills" },
  { id: "rules", subpath: "/agents/rules", label: "Rules" },
  { id: "memories", subpath: "/agents/context", label: "Memories" },
] as const

type SectionId = (typeof SECTIONS)[number]["id"]

const listFetcher = async (url: string): Promise<unknown[]> => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to load ${url}`)
  const body: unknown = await res.json()
  return Array.isArray(body) ? body : []
}

/**
 * Roster, Skills and Rules counts for the section tabs. Each shares its SWR
 * key with the section that lists it, so the tabs and the lists agree; a
 * count stays hidden until its list loads, and Memories has none.
 */
function useSectionCounts(): Partial<Record<SectionId, number>> {
  const { agents, isLoading, error } = useAgents()
  const skills = useSWR<unknown[]>("/api/skills", listFetcher)
  const rules = useSWR<unknown[]>("/api/rules?table=agent_rules", listFetcher)
  return {
    roster: isLoading || error ? undefined : agents.length,
    skills: skills.error ? undefined : skills.data?.length,
    rules: rules.error ? undefined : rules.data?.length,
  }
}

/**
 * The Agents page head every section shares: title, description, the
 * section's own actions and the Roster / Skills / Rules / Memories row.
 */
export function AgentsPageHead({
  actions,
  keepActions,
  phoneAction,
}: {
  actions?: ReactNode
  keepActions?: boolean
  /** The section's primary action for the phone chrome; memoize it. */
  phoneAction?: ReactNode
}) {
  const { scope } = useParams<{ scope: string }>()
  const counts = useSectionCounts()
  return (
    <PageHead
      title="Agents"
      description="Manage your agent roster, skills, rules, and memories."
      actions={actions}
      keepActions={keepActions}
      phoneAction={phoneAction}
    >
      <SubNav
        label="Agents sections"
        items={SECTIONS.map((section) => ({
          id: section.id,
          href: scopedHref(scope, section.subpath),
          label: section.label,
          count: counts[section.id],
          match: "prefix",
        }))}
      />
    </PageHead>
  )
}
