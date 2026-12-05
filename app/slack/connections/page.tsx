import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthNotice } from "@/components/auth/auth-notice";
import { Button } from "@/components/ui/button";
import { getProfileId } from "@/lib/auth";
import { loadSignedInEmail } from "@/lib/auth/signed-in-email";
import { isUuid } from "@/lib/uuid";
import { PRIVATE_NO_INDEX_ROBOTS } from "@/lib/seo";
import { resolveConnectionRecoveryBrowser } from "@/lib/slack/connection-recovery/browser";
import { connectionRecoveryPath } from "@/lib/slack/connection-recovery/presentation";

export const metadata: Metadata = { title: "Authorize connection — Mogplex", robots: PRIVATE_NO_INDEX_ROBOTS };

export default async function SlackConnectionsPage({ searchParams }: { searchParams: Promise<{ request?: string; complete?: string }> }) {
  const params = await searchParams;
  if (!params.request || !isUuid(params.request)) {
    return (
      <AuthNotice
        role="alert"
        title="Connection request unavailable"
        text="Open the connector card in Slack to start authorization."
      />
    );
  }
  const userId = await getProfileId();
  if (!userId) redirect(`/login?next=${encodeURIComponent(connectionRecoveryPath(params.request))}`);
  const [resolved, signedInEmail] = await Promise.all([
    resolveConnectionRecoveryBrowser({ requestId: params.request, userId }),
    loadSignedInEmail(userId),
  ]);
  if (!resolved) {
    return (
      <AuthNotice
        role="alert"
        title="Connection request unavailable"
        text="This request is no longer available to your linked account. Reopen the connector in Slack to check your account and access."
        signedInEmail={signedInEmail}
      />
    );
  }
  if (params.complete !== "1") redirect(resolved.authorizePath);
  return (
    <AuthNotice
      title="Return to Slack"
      text="Use Check access & continue in the connection dialog. Mogplex will verify access before continuing your saved request."
      signedInEmail={signedInEmail}
      action={
        <Button asChild size="lg">
          <a href={resolved.slackUrl}>Return to Slack</a>
        </Button>
      }
    />
  );
}
