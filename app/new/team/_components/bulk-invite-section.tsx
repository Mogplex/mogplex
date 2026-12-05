"use client";

import { NavArrowDown } from "iconoir-react";
import type { BulkInviteRole } from "@/app/api/teams/[teamId]/invites/bulk/route";
import { AuthHelp, AuthNote } from "@/components/auth/auth-field";
import { Button } from "@/components/ui/button";
import type { OrgMembersResponse } from "../types";

type BulkInviteSectionProps = {
  bulkInvite: boolean;
  onBulkInviteChange: (checked: boolean) => void;
  bulkInviteRole: BulkInviteRole;
  onBulkInviteRoleChange: (role: BulkInviteRole) => void;
  orgMembers: OrgMembersResponse | null;
  orgMembersLoading: boolean;
  orgMembersError: string | null;
  onLoadOrgMembers: () => void;
  bulkInviteNeedsPreview: boolean;
};

export function BulkInviteSection({
  bulkInvite,
  onBulkInviteChange,
  bulkInviteRole,
  onBulkInviteRoleChange,
  orgMembers,
  orgMembersLoading,
  orgMembersError,
  onLoadOrgMembers,
  bulkInviteNeedsPreview,
}: BulkInviteSectionProps) {
  const orgMembersWithEmail = orgMembers
    ? orgMembers.members.filter((m) => m.email).length
    : null;

  return (
    <>
      <label className="auth-choice">
        <input
          type="checkbox"
          checked={bulkInvite}
          onChange={(e) => onBulkInviteChange(e.target.checked)}
        />
        <span className="auth-choice-text">
          <span className="auth-choice-title">Send invites to org members</span>
          <span className="auth-choice-sub">
            One-time. We will not keep this in sync with GitHub.
          </span>
        </span>
      </label>

      {bulkInvite && (
        <div className="auth-stack pl-[26px]">
          <div className="auth-row">
            <span className="auth-help">Invite as</span>
            <div className="auth-input-wrap auth-select h-8 w-36">
              <select
                aria-label="Role for org invites"
                value={bulkInviteRole}
                onChange={(e) =>
                  onBulkInviteRoleChange(e.target.value as BulkInviteRole)
                }
                className="auth-input text-sm"
              >
                <option value="developer">Developer</option>
                <option value="viewer">Viewer</option>
                <option value="admin">Admin</option>
              </select>
              <NavArrowDown aria-hidden width={16} height={16} className="auth-select-icon" />
            </div>
          </div>

          <div>
            <Button
              type="button"
              variant="secondary"
              onClick={onLoadOrgMembers}
              disabled={orgMembersLoading}
            >
              {orgMembersLoading
                ? "Loading members..."
                : orgMembers
                  ? "Refresh members"
                  : "Preview members"}
            </Button>
          </div>

          {orgMembersError && <AuthHelp tone="bad">{orgMembersError}</AuthHelp>}

          {bulkInviteNeedsPreview && !orgMembersError && !orgMembersLoading && (
            <AuthNote>
              Preview members before creating the team so invites can be sent.
            </AuthNote>
          )}

          {orgMembers && orgMembersWithEmail !== null && (
            <AuthHelp>
              {orgMembersWithEmail} member
              {orgMembersWithEmail === 1 ? "" : "s"} with a public email
              {orgMembers.no_email_count > 0
                ? ` · ${orgMembers.no_email_count} have no public email (invite manually)`
                : null}
            </AuthHelp>
          )}
        </div>
      )}
    </>
  );
}
