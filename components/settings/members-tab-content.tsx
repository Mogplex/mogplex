"use client";

import { Chip, Field, SelectField } from "@/components/kit/controls";
import {
  SettingsAvatar,
  SettingsCard,
  SettingsForm,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "@/components/kit/settings";
import { MoreHoriz, Send } from "iconoir-react";
import { SettingsStatus } from "@/components/settings/settings-status";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { TeamMembersResponse } from "@/lib/team-api-types";
import { formatTeamRole } from "@/lib/team-role-label";
import type { TeamRole } from "@/lib/team-capabilities";
import { formatDate, roleOptions } from "./team-settings-helpers";

/** The invite email field; the phone chrome's Invite action jumps here. */
export const TEAM_INVITE_EMAIL_ID = "team-invite-email";

type MembersTabContentProps = {
  membersData: TeamMembersResponse | undefined;
  membersError: Error | undefined;
  canManageMembers: boolean;
  busyKey: string | null;
  inviteEmail: string;
  setInviteEmail: (value: string) => void;
  inviteRole: "admin" | "developer" | "viewer";
  setInviteRole: (value: "admin" | "developer" | "viewer") => void;
  inviteMember: () => void;
  updateMemberRole: (userId: string, role: TeamRole) => void;
  removeMember: (userId: string) => void;
  mutateInvite: (inviteId: string, action: "resend" | "revoke") => void;
  nextOwnerUserId: string;
  setNextOwnerUserId: (value: string) => void;
  ownerTransferCandidates: Array<{
    userId: string;
    name: string | null;
    username: string | null;
    email: string | null;
  }>;
  transferOwnership: () => void;
};

function memberLabel(member: {
  name: string | null;
  username: string | null;
  email: string | null;
  userId: string;
}) {
  return member.name || member.username || member.email || member.userId;
}

export function MembersTabContent({
  membersData,
  membersError,
  canManageMembers,
  busyKey,
  inviteEmail,
  setInviteEmail,
  inviteRole,
  setInviteRole,
  inviteMember,
  updateMemberRole,
  removeMember,
  mutateInvite,
  nextOwnerUserId,
  setNextOwnerUserId,
  ownerTransferCandidates,
  transferOwnership,
}: MembersTabContentProps) {
  const members = membersData?.members ?? [];
  const invites = membersData?.invites ?? [];
  return (
    <>
      <SettingsSection
        title="Members"
        count={members.length > 0 ? members.length : undefined}
      >
        {membersError && (
          <SettingsNote tone="bad" lead={<SettingsStatus tone="bad" />}>
            Unable to load members.
          </SettingsNote>
        )}
        <SettingsCard>
          {members.map((member) => {
            const options = membersData
              ? roleOptions(membersData.viewer.role, member.role)
              : [];
            const canEdit = canManageMembers && !member.isCurrentUser && options.length > 0;
            return (
              <SettingsRow
                key={member.userId}
                nowrap
                lead={<SettingsAvatar name={memberLabel(member)} src={member.avatarUrl} round />}
                label={
                  <>
                    {memberLabel(member)}
                    {member.isCurrentUser ? <span className="set-members-you">you</span> : null}
                  </>
                }
                description={`${member.email ?? "No email"} · joined ${formatDate(member.joinedAt)}`}
                end={
                  canEdit ? (
                    <>
                      <SelectField
                        label={`Role for ${memberLabel(member)}`}
                        className="set-members-role"
                        value={member.role}
                        disabled={busyKey === `role:${member.userId}`}
                        onChange={(event) =>
                          void updateMemberRole(
                            member.userId,
                            event.target.value as TeamRole
                          )
                        }
                      >
                        {options.map((role) => (
                          <option key={role} value={role}>{formatTeamRole(role)}</option>
                        ))}
                      </SelectField>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="max-lg:hidden"
                        disabled={busyKey === `remove:${member.userId}`}
                        onClick={() => void removeMember(member.userId)}
                      >
                        Remove
                      </Button>
                      <MemberMoreMenu
                        label={memberLabel(member)}
                        disabled={busyKey === `remove:${member.userId}`}
                        onRemove={() => void removeMember(member.userId)}
                      />
                    </>
                  ) : (
                    <Chip>{formatTeamRole(member.role)}</Chip>
                  )
                }
              />
            );
          })}
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title="Pending invites"
        count={invites.length > 0 ? invites.length : undefined}
        description="Unused invitation links for this team."
      >
        <SettingsCard>
          {canManageMembers && (
            <SettingsForm>
              <Field label="Invite by email">
                <input
                  id={TEAM_INVITE_EMAIL_ID}
                  type="email"
                  className="app-input w-full"
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  placeholder="teammate@example.com"
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && inviteEmail.trim()) void inviteMember();
                  }}
                />
              </Field>
              <SelectField
                label="Role for the invitation"
                value={inviteRole}
                onChange={(event) =>
                  setInviteRole(event.target.value as typeof inviteRole)
                }
              >
                {membersData?.viewer.role === "owner" && <option value="admin">Admin</option>}
                <option value="developer">Developer</option>
                <option value="viewer">Viewer</option>
              </SelectField>
              <span className="app-set-form-actions">
                <Button
                  type="button"
                  size="sm"
                  className="h-8"
                  disabled={busyKey === "invite" || !inviteEmail.trim()}
                  onClick={() => void inviteMember()}
                >
                  {busyKey === "invite" ? "Sending..." : "Invite"}
                </Button>
              </span>
            </SettingsForm>
          )}
          {invites.length === 0 && (
            <SettingsRow
              label={<span className="font-normal text-[var(--text-3)]">No pending invites.</span>}
            />
          )}
          {invites.map((invite) => (
            <SettingsRow
              key={invite.id}
              stack
              lead={
                <SettingsAvatar
                  name={invite.email}
                  round
                  icon={<Send aria-hidden="true" className="set-members-send" />}
                />
              }
              label={invite.email}
              description={`${formatTeamRole(invite.role)} · expires ${formatDate(invite.expiresAt)}`}
              end={
                canManageMembers ? (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busyKey === `resend:${invite.id}`}
                      onClick={() => void mutateInvite(invite.id, "resend")}
                    >
                      Resend
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busyKey === `revoke:${invite.id}`}
                      onClick={() => void mutateInvite(invite.id, "revoke")}
                    >
                      Revoke
                    </Button>
                  </>
                ) : (
                  <Chip>Pending</Chip>
                )
              }
            />
          ))}
        </SettingsCard>
      </SettingsSection>

      {membersData?.viewer.role === "owner" && (
        <SettingsSection
          title="Ownership"
          description="Transfer owner permissions to an existing admin."
        >
          <SettingsCard>
            <SettingsForm>
              <Field label="New owner">
                <SelectField
                  className="w-full [&>select]:h-8 [&>select]:w-full"
                  value={nextOwnerUserId}
                  onChange={(event) => setNextOwnerUserId(event.target.value)}
                >
                  <option value="">Select an admin</option>
                  {ownerTransferCandidates.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {memberLabel(member)}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <span className="app-set-form-actions">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-8"
                  disabled={busyKey === "transfer-owner" || !nextOwnerUserId}
                  onClick={() => void transferOwnership()}
                >
                  {busyKey === "transfer-owner" ? "Transferring..." : "Transfer"}
                </Button>
              </span>
            </SettingsForm>
          </SettingsCard>
        </SettingsSection>
      )}
    </>
  );
}

/**
 * Phone-only "more" button for a member row: the role select stays inline
 * and Remove moves into this menu so the row keeps one line.
 */
function MemberMoreMenu({
  label,
  disabled,
  onRemove,
}: {
  label: string;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          aria-label={`More for ${label}`}
        >
          <MoreHoriz aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem disabled={disabled} onSelect={onRemove}>
          Remove from team
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
