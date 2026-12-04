"use client"
import { Suspense } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { TopBar } from "@/components/top-bar"
import { StatusBar } from "@/components/status-bar"
import { AppSidebar } from "@/components/app-sidebar"
import { MogplexMark } from "@/components/brand/mogplex-mark"
import { CommandPaletteProvider } from "@/components/command-palette-provider"
import { NewModelsDialog } from "@/components/new-models-dialog"
import { GithubInstallToast } from "@/components/connections/github-install-toast"
import { scopedHref } from "@/lib/scoped-href"

/**
 * App shell from the design boards: a 44px chrome row over the sidebar and an
 * inset content pane with the status bar at its foot. Below 1024px the chrome
 * grows to 56px, the sidebar moves into a sheet, and the pane fills the screen.
 */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { scope } = useParams<{ scope: string }>()
  return (
    <CommandPaletteProvider>
      <div
        className="app-shell pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]"
        data-testid="dashboard-shell"
      >
        {/* A div, not <header>: Control's task header is the page's one banner
            landmark and the e2e suite addresses it by role. */}
        <div className="app-chrome">
          <Link
            href={scopedHref(scope, "/control")}
            aria-label="Mogplex home"
            className="app-chrome-mark focus-visible:outline-ring outline-none focus-visible:outline-1"
          >
            <MogplexMark className="size-7" />
          </Link>
          <TopBar />
        </div>
        <AppSidebar />
        <div className="app-pane">
          <div className="app-shell-content min-h-0 flex-1 overflow-auto">
            {children}
          </div>
          <StatusBar />
        </div>
      </div>
      <NewModelsDialog />
      <Suspense fallback={null}>
        <GithubInstallToast />
      </Suspense>
    </CommandPaletteProvider>
  )
}
