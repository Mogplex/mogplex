"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Page, PageHead } from "@/components/kit/page-head";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { McpServersPageClient } from "@/components/settings/mcp-servers-page-client";
import { ConnectionsSection } from "./connections-section";
import { SlackInstallToast } from "./slack-install-toast";

const TAB_CLASS = "app-tab data-[state=active]:bg-[var(--wash)]";

export const CONNECTIONS_HEAD = {
  title: "Connections",
  description: "Give your agents access to the services you use.",
} as const;

/**
 * The Connections page: one head with Integrations / MCP Servers as 28px
 * tabs (`?tab=mcp` selects the second), each tab a panel of its own.
 */
export function ConnectionsTabs() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") === "mcp" ? "mcp" : "integrations";

  const changeTab = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value === "mcp") params.set("tab", "mcp");
    else params.delete("tab");
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return (
    <Page>
      <Tabs value={tab} onValueChange={changeTab} className="gap-0">
        <PageHead title={CONNECTIONS_HEAD.title} description={CONNECTIONS_HEAD.description}>
          <TabsList aria-label="Connections sections" className="app-subnav h-auto w-auto">
            <TabsTrigger value="integrations" className={TAB_CLASS}>Integrations</TabsTrigger>
            <TabsTrigger value="mcp" className={TAB_CLASS}>MCP Servers</TabsTrigger>
          </TabsList>
        </PageHead>
        <TabsContent value="integrations">
          <SlackInstallToast />
          <ConnectionsSection />
        </TabsContent>
        <TabsContent value="mcp">
          <McpServersPageClient />
        </TabsContent>
      </Tabs>
    </Page>
  );
}
