import type { Metadata } from "next";
import { Mail } from "iconoir-react";
import Link from "next/link";
import { AuthHelp, AuthNote } from "@/components/auth/auth-field";
import { AuthNotice } from "@/components/auth/auth-notice";
import { AuthShell } from "@/components/auth/auth-shell";
import { SocialButtons } from "@/components/auth/social-buttons";
import { Button } from "@/components/ui/button";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getProfileId } from "@/lib/auth";
import { scopeInitials } from "@/lib/scope-initials";
import { PRIVATE_NO_INDEX_ROBOTS } from "@/lib/seo";
import { InviteAcceptForm } from "./invite-accept-form";

export const metadata: Metadata = {
  title: "Team invitation — Mogplex",
  robots: PRIVATE_NO_INDEX_ROBOTS,
};

type Invite = {
  id: string;
  team_id: string;
  email: string;
  role: "admin" | "developer" | "viewer";
  expires_at: string;
  accepted_at: string | null;
  invited_by_user_id: string | null;
};

async function loadInvite(token: string): Promise<Invite | null> {
  const { data } = await supabaseAdmin
    .from("team_invites")
    .select(
      "id, team_id, email, role, expires_at, accepted_at, invited_by_user_id"
    )
    .eq("token", token)
    .maybeSingle();
  return (data as Invite | null) ?? null;
}

function isInviteExpired(expiresAt: string): boolean {
  return new Date(expiresAt).getTime() < Date.now();
}

// Rendered on the server, so a fixed locale and zone keep the date the same
// for every reader instead of following the server's own settings.
const expiryFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

async function loadCurrentEmail(): Promise<string | null> {
  const profileId = await getProfileId();
  if (!profileId) return null;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("email")
    .eq("id", profileId)
    .maybeSingle();
  return (profile?.email as string | null) ?? null;
}

const homeAction = (
  <Button asChild size="lg">
    <Link href="/">Home</Link>
  </Button>
);

export default async function InviteAcceptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await loadInvite(token);

  if (!invite) {
    return (
      <AuthNotice
        role="alert"
        title="Invitation not found"
        text="This invitation link is invalid. Ask whoever sent it to send a fresh one."
        action={homeAction}
      />
    );
  }

  const { data: team } = await supabaseAdmin
    .from("teams")
    .select("name, slug")
    .eq("id", invite.team_id)
    .single();

  const teamName = (team?.name as string | null) || "the team";
  const teamSlug = (team?.slug as string | null) ?? null;

  const { data: inviter } = invite.invited_by_user_id
    ? await supabaseAdmin
        .from("profiles")
        .select("name, username")
        .eq("id", invite.invited_by_user_id)
        .maybeSingle()
    : { data: null };

  const inviterName =
    (inviter?.name as string | null) ||
    (inviter?.username as string | null) ||
    null;

  const expired = isInviteExpired(invite.expires_at);
  const alreadyAccepted = Boolean(invite.accepted_at);
  const expiresOn = expiryFormat.format(new Date(invite.expires_at));

  if (expired || alreadyAccepted) {
    return (
      <AuthNotice
        role="alert"
        title={
          alreadyAccepted ? "Invitation already accepted" : "Invitation expired"
        }
        text={
          alreadyAccepted
            ? `This invitation to ${teamName} has already been used.`
            : `This invitation to ${teamName} expired on ${expiresOn}. Ask an admin to send a fresh one.`
        }
        action={homeAction}
      />
    );
  }

  const currentEmail = await loadCurrentEmail();
  const inviteEmail = invite.email.toLowerCase();
  const loggedIn = currentEmail !== null;
  const emailMatch =
    loggedIn && currentEmail!.toLowerCase() === inviteEmail;
  const roleLabel =
    invite.role.charAt(0).toUpperCase() + invite.role.slice(1);

  return (
    <AuthShell
      title={`Join ${teamName} on Mogplex`}
      subtitle={
        <>
          {inviterName ? `${inviterName} invited you ` : "You were invited "}to
          join <b>{teamName}</b> as a <b>{invite.role}</b>.
        </>
      }
      signedInEmail={currentEmail}
      lead={
        <span className="auth-tile" aria-hidden="true">
          {scopeInitials(teamName)}
        </span>
      }
    >
      <dl className="auth-props">
        <div>
          <dt>Team</dt>
          <dd>
            {teamName}
            {teamSlug ? ` · mogplex.com/${teamSlug}` : ""}
          </dd>
        </div>
        <div>
          <dt>Role</dt>
          <dd>{roleLabel}</dd>
        </div>
        <div>
          <dt>Invited by</dt>
          <dd>{inviterName ?? "A team admin"}</dd>
        </div>
        <div>
          <dt>Expires</dt>
          <dd>{expiresOn}</dd>
        </div>
      </dl>
      <AuthNote icon={<Mail aria-hidden width={16} height={16} />}>
        Invitation sent to <b>{inviteEmail}</b>
      </AuthNote>

      {!loggedIn ? (
        <div className="auth-stack">
          <SocialButtons
            next={`/invite/${token}`}
            source="invite_page"
            primary="github"
          />
          <AuthHelp>Sign in to accept this invitation.</AuthHelp>
        </div>
      ) : (
        <InviteAcceptForm
          token={token}
          emailMatch={emailMatch}
          inviteEmail={inviteEmail}
          currentEmail={currentEmail!}
        />
      )}
    </AuthShell>
  );
}
