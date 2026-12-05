import type { Metadata } from "next";
import { getScopeContext } from "@/lib/scope-context";
import { ConnectionsTabs } from "@/components/connections/connections-tabs";
import { TeamConnectionsNotice } from "@/components/connections/team-connections-notice";

export const metadata: Metadata = {
  title: "Connections | Mogplex",
  description: "Give your agents access to the services you use.",
  robots: { index: false, follow: false },
};

export default async function ConnectionsPage() {
  const scope = await getScopeContext();
  return scope.kind === "personal" ? <ConnectionsTabs /> : <TeamConnectionsNotice />;
}
