"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import useSWR from "swr"
import { GitBranch, GitCommit, OpenNewWindow, Packages } from "iconoir-react"
import { scopedHref } from "@/lib/scoped-href"
import { fetchJsonObject } from "@/lib/client-fetch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { useRepos } from "@/hooks/use-repos"
import { SkeletonList } from "@/components/skeleton-list"
import { Page, PageHead } from "@/components/kit/page-head"
import { Chip, Toolbar } from "@/components/kit/controls"
import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table"
import { EmptyState } from "@/components/kit/empty-state"
import { StatusDot } from "@/components/kit/status-dot"

type DeliveryTab = "queue" | "pulls" | "deployments" | "releases"

const TABS: Array<{ value: DeliveryTab; label: string }> = [
  { value: "queue", label: "Queue" },
  { value: "pulls", label: "Pull requests" },
  { value: "deployments", label: "Deployments" },
  { value: "releases", label: "Releases" },
]

type PullRequest = {
  number: number
  title: string
  state: string
  html_url: string
  user: { login: string }
  additions: number
  deletions: number
  changed_files: number
}

type PullsResponse = {
  pulls: PullRequest[]
  diff: string | null
}

const ENVIRONMENTS = ["Preview", "Staging", "Production"] as const

/**
 * Delivery hub: the three environments as an overview, then the queue, open
 * pull requests, deployments and releases behind URL-synced tabs (`?tab=`).
 */
export function DeliveryHub() {
  const { scope } = useParams<{ scope: string }>()
  const searchParams = useSearchParams()
  const tabParam = searchParams?.get("tab") ?? "queue"
  const currentTab = TABS.some((tab) => tab.value === tabParam)
    ? (tabParam as DeliveryTab)
    : "queue"

  const href = useCallback(
    (path: string) => scopedHref(scope, path),
    [scope]
  )

  return (
    <Page>
      <Tabs value={currentTab} className="gap-0">
        <PageHead
          title="Delivery"
          description="Agent output on its way to production. Integration queue, PRs, deployments, and releases."
        >
          <div aria-label="Environments" className="grid grid-cols-1 gap-2 lg:grid-cols-3">
            {ENVIRONMENTS.map((name) => (
              <EnvironmentCard key={name} name={name} />
            ))}
          </div>
          <TabsList aria-label="Delivery views" className="app-subnav h-auto w-auto">
            {TABS.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                asChild
                className="app-tab data-[state=active]:bg-[var(--wash)]"
              >
                <Link href={href(`/delivery?tab=${tab.value}`)}>{tab.label}</Link>
              </TabsTrigger>
            ))}
          </TabsList>
        </PageHead>

        <TabsContent value="queue">
          <EmptyState
            className="pt-12"
            icon={<GitBranch aria-hidden="true" />}
            title="No changes queued"
            text="Change sets from agent worktrees appear here when ready for review and merge, ordered by readiness with blocked items first."
          />
        </TabsContent>
        <TabsContent value="pulls">
          <PullRequestsTab />
        </TabsContent>
        <TabsContent value="deployments">
          <EmptyState
            className="pt-12"
            icon={<GitCommit aria-hidden="true" />}
            title="No deployments yet"
            text="Deployments track promoted artifacts across preview, staging and production, with rollout progress, health checks and rollback."
          />
        </TabsContent>
        <TabsContent value="releases">
          <EmptyState
            className="pt-12"
            icon={<Packages aria-hidden="true" />}
            title="No releases yet"
            text="Releases bundle merged change sets into versioned packages and track what went into each deployment."
          />
        </TabsContent>
      </Tabs>
    </Page>
  )
}

/** One environment; nothing is deployed through Mogplex yet. */
function EnvironmentCard({ name }: { name: (typeof ENVIRONMENTS)[number] }) {
  return (
    <div className="app-panel flex flex-col gap-1 !p-3">
      <span className="flex items-center gap-2 font-medium text-[var(--text-1)]">
        <StatusDot tone="empty" />
        {name}
      </span>
      <span className="app-meta">Nothing deployed</span>
    </div>
  )
}

function authorKind(login: string) {
  return login.includes("bot") || login.includes("[bot]") ? "agent" : "human"
}

function PullRequestsTab() {
  const { repos, isLoading: reposLoading } = useRepos()
  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null)

  const repoId = selectedRepoId ?? repos[0]?.id

  const { data, isLoading } = useSWR<PullsResponse>(
    repoId ? `/api/github/pulls?repo_id=${repoId}` : null,
    (url: string) => fetchJsonObject<PullsResponse>(url, "Failed to load pull requests"),
    { revalidateOnFocus: false }
  )

  const pulls = data?.pulls ?? []
  const repoName = repos.find((repo) => repo.id === repoId)?.full_name

  return (
    <>
      <Toolbar>
        <span className="app-meta">Open pull requests across your connected repositories.</span>
        {repos.length > 1 ? (
          <label className="ml-auto flex items-center gap-2">
            <span className="sr-only">Repository</span>
            <select
              value={selectedRepoId ?? ""}
              onChange={(event) => setSelectedRepoId(event.target.value || null)}
              className="h-7 rounded-md bg-[var(--wash)] px-2 text-sm text-[var(--text-1)] outline-none focus-visible:outline-2 focus-visible:outline-ring"
            >
              {repos.map((repo) => (
                <option key={repo.id} value={repo.id}>
                  {repo.full_name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </Toolbar>

      {reposLoading || isLoading ? (
        <SkeletonList label="Loading pull requests" rowClassName="h-11 rounded-lg" />
      ) : repos.length === 0 ? (
        <EmptyState
          className="pt-8"
          icon={<GitCommit aria-hidden="true" />}
          title="No repositories connected"
          text="Connect a repository to see pull requests."
        />
      ) : pulls.length === 0 ? (
        <EmptyState
          className="pt-8"
          icon={<GitCommit aria-hidden="true" />}
          title="No open pull requests"
          text="Pull requests opened by agents or humans will appear here."
        />
      ) : (
        <DataTable data-testid="delivery-pulls" columns="14px 64px minmax(0, 1fr) 176px 88px 28px">
          <DataTableHead>
            <DataTableHeadCell />
            <DataTableHeadCell>PR</DataTableHeadCell>
            <DataTableHeadCell>Title</DataTableHeadCell>
            <DataTableHeadCell>Author</DataTableHeadCell>
            <DataTableHeadCell align="end">Changes</DataTableHeadCell>
            <DataTableHeadCell>
              <span className="sr-only">Actions</span>
            </DataTableHeadCell>
          </DataTableHead>
          {pulls.map((pr) => (
            <DataTableRow key={pr.number} data-testid={`delivery-pull-${pr.number}`}>
              <DataCell variant="lead">
                <StatusDot tone={pr.state === "open" ? "ok" : "neutral"} label={pr.state} />
              </DataCell>
              <DataCell deskOnly className="font-mono">
                #{pr.number}
              </DataCell>
              <DataCell variant="main" className="flex-col items-start gap-0">
                <span className="max-w-full truncate">{pr.title}</span>
                <span className="max-w-full truncate text-xs font-normal text-[var(--text-3)]">
                  {repoName}
                  <span className="lg:hidden"> #{pr.number}</span>
                  {" · "}
                  {pr.changed_files} file{pr.changed_files === 1 ? "" : "s"}
                </span>
              </DataCell>
              <DataCell className="flex items-center gap-1.5">
                <span className="truncate font-mono text-[var(--text-2)]">{pr.user.login}</span>
                <Chip>{authorKind(pr.user.login)}</Chip>
              </DataCell>
              <DataCell variant="end" className="font-mono text-[var(--text-2)]">
                +{pr.additions} −{pr.deletions}
              </DataCell>
              <DataCell variant="end" className="overflow-visible">
                <Button asChild variant="ghost" size="icon-sm">
                  <a
                    href={pr.html_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`View #${pr.number} on GitHub`}
                  >
                    <OpenNewWindow className="size-3.5" />
                  </a>
                </Button>
              </DataCell>
            </DataTableRow>
          ))}
        </DataTable>
      )}
    </>
  )
}
