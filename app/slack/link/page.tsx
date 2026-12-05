import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthNotice } from "@/components/auth/auth-notice";
import { Button } from "@/components/ui/button";
import { getProfileId } from "@/lib/auth";
import { loadSignedInEmail } from "@/lib/auth/signed-in-email";
import { PRIVATE_NO_INDEX_ROBOTS } from "@/lib/seo";
import { consumeSlackUserLinkToken } from "@/lib/slack/installations";

export const metadata: Metadata = {
  title: "Slack account link — Mogplex",
  robots: PRIVATE_NO_INDEX_ROBOTS,
};

type SlackLinkPageProps = {
  searchParams: Promise<{ token?: string }>;
};

// Matches crypto.randomBytes(32).toString("base64url"): 43 chars, no padding.
const SLACK_LINK_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isValidSlackLinkToken(token: string) {
  return SLACK_LINK_TOKEN_PATTERN.test(token);
}

export function buildLoginRedirect(token: string) {
  return `/login?next=${encodeURIComponent(`/slack/link?token=${encodeURIComponent(token)}`)}`;
}

function SlackLinkNotice({
  title,
  description,
  signedInEmail,
}: {
  title: string;
  description: string;
  signedInEmail?: string | null;
}) {
  return (
    <AuthNotice
      role="alert"
      title={title}
      text={description}
      signedInEmail={signedInEmail}
      action={
        <Button asChild size="lg">
          <a href="slack://open">Return to Slack</a>
        </Button>
      }
    />
  );
}

export default async function SlackLinkPage({
  searchParams,
}: SlackLinkPageProps) {
  const { token = "" } = await searchParams;
  if (!isValidSlackLinkToken(token)) {
    const description =
      token.length === 0
        ? "This Slack account link is missing its token. Return to Slack and ask Mogplex for a fresh link."
        : "This Slack account link is not valid. Return to Slack and ask Mogplex for a fresh link.";
    return (
      <SlackLinkNotice
        title="Slack link unavailable"
        description={description}
      />
    );
  }

  const userId = await getProfileId();
  if (!userId) redirect(buildLoginRedirect(token));

  let mapping;
  try {
    mapping = await consumeSlackUserLinkToken({
      token,
      mogplexUserId: userId,
    });
  } catch (error) {
    console.error("[slack-link] failed to consume Slack link token", error);
    return (
      <SlackLinkNotice
        title="Slack link unavailable"
        description="Mogplex could not finish linking Slack right now. Return to Slack and try the link again."
        signedInEmail={await loadSignedInEmail(userId)}
      />
    );
  }

  if (!mapping) {
    return (
      <SlackLinkNotice
        title="Slack link expired"
        description="This Slack account link is no longer valid. Return to Slack and ask Mogplex for a new one."
        signedInEmail={await loadSignedInEmail(userId)}
      />
    );
  }

  return <SlackLinkedNotice signedInEmail={await loadSignedInEmail(userId)} />;
}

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
