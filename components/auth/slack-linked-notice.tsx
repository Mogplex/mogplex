import Link from "next/link";
import { AuthNotice } from "@/components/auth/auth-notice";
import { Button } from "@/components/ui/button";

/** Rendered by /slack/link once the link token is consumed. */
export function SlackLinkedNotice({
  signedInEmail,
}: {
  signedInEmail: string | null;
}) {
  return (
    <AuthNotice
      title="Slack linked"
      text="Your Slack account is linked to Mogplex. Return to Slack to continue, or open your connections to see the workspace."
      signedInEmail={signedInEmail}
      action={
        <>
          <Button asChild size="lg">
            <a href="slack://open">Return to Slack</a>
          </Button>
          <Button asChild size="lg" variant="ghost">
            {/* The proxy resolves this path to the personal scope. */}
            <Link href="/connections">Open connections</Link>
          </Button>
        </>
      }
    />
  );
}
