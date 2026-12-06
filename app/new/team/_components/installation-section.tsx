"use client";

import { NavArrowDown } from "iconoir-react";
import { GithubGlyph } from "@/components/auth/social-buttons";
import type { BulkInviteRole } from "@/app/api/teams/[teamId]/invites/bulk/route";
import type { Installation, OrgMembersResponse } from "../types";
import { BulkInviteSection } from "./bulk-invite-section";

type InstallationSectionProps = {
  installations: Installation[];
  attachInstallation: boolean;
  onAttachInstallationChange: (checked: boolean) => void;
  selectedInstallationId: number | null;
  onSelectedInstallationIdChange: (id: number | null) => void;
  selectedIsOrg: boolean;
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

export function InstallationSection({
  installations,
  attachInstallation,
  onAttachInstallationChange,
  selectedInstallationId,
  onSelectedInstallationIdChange,
  selectedIsOrg,
  bulkInvite,
  onBulkInviteChange,
  bulkInviteRole,
  onBulkInviteRoleChange,
  orgMembers,
  orgMembersLoading,
  orgMembersError,
  onLoadOrgMembers,
  bulkInviteNeedsPreview,
}: InstallationSectionProps) {
  if (installations.length === 0) {
    return null;
  }

  return (
    <div className="auth-block">
      <label className="auth-choice">
        <input
          type="checkbox"
          checked={attachInstallation}
          onChange={(e) => onAttachInstallationChange(e.target.checked)}
        />
        <span className="auth-choice-text">
          <span className="auth-choice-title">Attach a GitHub installation</span>
          <span className="auth-choice-sub">
            Lets this team see repos installed under the selected account.
          </span>
        </span>
      </label>

      {attachInstallation && (
        <InstallationPicker
          installations={installations}
          selectedInstallationId={selectedInstallationId}
          onChange={onSelectedInstallationIdChange}
        />
      )}

      {attachInstallation && selectedIsOrg && (
        <BulkInviteSection
          bulkInvite={bulkInvite}
          onBulkInviteChange={onBulkInviteChange}
          bulkInviteRole={bulkInviteRole}
          onBulkInviteRoleChange={onBulkInviteRoleChange}
          orgMembers={orgMembers}
          orgMembersLoading={orgMembersLoading}
          orgMembersError={orgMembersError}
          onLoadOrgMembers={onLoadOrgMembers}
          bulkInviteNeedsPreview={bulkInviteNeedsPreview}
        />
      )}
    </div>
  );
}

const scopeOf = (inst: Installation) =>
  inst.scope_label || inst.target_type || "Account";

/**
 * The GitHub account picker as the board draws it: a 40px field with the
 * GitHub glyph, the login and a dimmed "(Organization)". A native option
 * cannot dim part of its text, so the field shows the selection in a span
 * and a transparent native select over it keeps the keyboard and the
 * platform picker.
 */
function InstallationPicker({
  installations,
  selectedInstallationId,
  onChange,
}: {
  installations: Installation[];
  selectedInstallationId: number | null;
  onChange: (id: number | null) => void;
}) {
  const selected =
    installations.find((inst) => inst.installation_id === selectedInstallationId) ??
    installations[0];
  return (
    <div className="auth-input-wrap auth-select auth-picker">
      <span className="auth-picker-value" aria-hidden="true">
        <GithubGlyph />
        {selected ? (
          <span className="auth-picker-text">
            {selected.account_login ?? `Installation ${selected.installation_id}`}{" "}
            <span className="auth-picker-scope">({scopeOf(selected)})</span>
          </span>
        ) : null}
      </span>
      <select
        aria-label="GitHub installation"
        value={selectedInstallationId !== null ? String(selectedInstallationId) : ""}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        className="auth-picker-native"
      >
        {installations.map((inst) => (
          <option key={inst.installation_id} value={String(inst.installation_id)}>
            {inst.account_login ?? `Installation ${inst.installation_id}`} ({scopeOf(inst)})
          </option>
        ))}
      </select>
      <NavArrowDown aria-hidden width={16} height={16} className="auth-select-icon" />
    </div>
  );
}
