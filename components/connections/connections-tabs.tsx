"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { Page, PageHead } from "@/components/kit/page-head";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { McpServersPageClient } from "@/components/settings/mcp-servers-page-client";
import { ConnectionsSection } from "./connections-section";
import { SlackInstallToast } from "./slack-install-toast";

const TAB_CLASS = "app-tab data-[state=active]:bg-[var(--wash)]";

/** Muted count after a tab label; hidden from the tab's name so the panels keep plain names. */
function TabCount({ value }: { value: number | undefined }) {
  if (value === undefined) return null;
  return <span aria-hidden="true" className="app-count">{value}</span>;
}

export const CONNECTIONS_HEAD = {
  title: "Connections",
  description: "Give your agents access to the services you use.",
} as const;

/**
 * The Connections page: one head with Integrations / MCP servers as 28px
 * tabs (`?tab=mcp` selects the second), each tab a panel of its own. A tab
 * shows its count once its panel has loaded the list; the counts are read
 * from the SWR cache only, so the MCP list is still fetched only when its
 * tab opens.
 */
export function ConnectionsTabs() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") === "mcp" ? "mcp" : "integrations";
  const { data: connections } = useSWR<{ connections: unknown[] }>("/api/connections", null);
  const { data: servers } = useSWR<{ servers: unknown[] }>("/api/mcp-servers", null);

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
            <TabsTrigger value="integrations" className={TAB_CLASS}>
              Integrations
              <TabCount value={connections?.connections.length} />
            </TabsTrigger>
            <TabsTrigger value="mcp" className={TAB_CLASS}>
              MCP servers
              <TabCount value={servers?.servers.length} />
            </TabsTrigger>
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
