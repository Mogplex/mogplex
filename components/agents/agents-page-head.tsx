"use client"

import { useParams } from "next/navigation"
import type { ReactNode } from "react"
import { PageHead } from "@/components/kit/page-head"
import { SubNav } from "@/components/kit/subnav"
import { scopedHref } from "@/lib/scoped-href"

const SECTIONS = [
  { id: "roster", subpath: "/agents/roster", label: "Roster" },
  { id: "skills", subpath: "/agents/skills", label: "Skills" },
  { id: "rules", subpath: "/agents/rules", label: "Rules" },
  { id: "memories", subpath: "/agents/context", label: "Memories" },
] as const

/**
 * The Agents page head every section shares: title, description, the
 * section's own actions and the Roster / Skills / Rules / Memories row.
 */
export function AgentsPageHead({
  actions,
  keepActions,
}: {
  actions?: ReactNode
  keepActions?: boolean
}) {
  const { scope } = useParams<{ scope: string }>()
  return (
    <PageHead
      title="Agents"
      description="Manage your agent roster, skills, rules, and memories."
      actions={actions}
      keepActions={keepActions}
    >
      <SubNav
        label="Agents sections"
        items={SECTIONS.map((section) => ({
          id: section.id,
          href: scopedHref(scope, section.subpath),
          label: section.label,
          match: "prefix",
        }))}
      />
    </PageHead>
  )
}
