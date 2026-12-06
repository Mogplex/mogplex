"use client";

import { Plus, Trash } from "iconoir-react";
import { useMemo } from "react";
import { Page, PageHead } from "@/components/kit/page-head";
import {
  SettingsAvatar,
  SettingsCard,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "@/components/kit/settings";
import { SettingsStatus } from "@/components/settings/settings-status";
import { DecisionChecksSection } from "@/components/settings/decision-checks-section";
import { TeamApiKeyAccessSection } from "@/components/settings/team-api-key-access-section";
import { Button } from "@/components/ui/button";
import { scopeInitial } from "@/lib/scope-initials";
import { useTeamSettingsActions } from "./use-team-settings-actions";
import { JumpToFieldButton } from "./jump-to-field-button";
import { MembersTabContent, TEAM_INVITE_EMAIL_ID } from "./members-tab-content";
import { TeamJoinSettings } from "./team-join-settings";
import { KeysTabContent } from "./keys-tab-content";
import {
  ModelsTabContent,
  SaveModelAllowlistButton,
} from "./models-tab-content";
import { AuditTabContent } from "./audit-tab-content";
import "./team-settings.css";

/** Members' phone chrome action: Invite jumps to the invite form. */
const INVITE_PHONE_ACTION = (
  <JumpToFieldButton targetId={TEAM_INVITE_EMAIL_ID}>
    <Plus aria-hidden="true" />
    Invite
  </JumpToFieldButton>
);

/** Page subs as the board writes them; the team name is prefixed once it loads. */
const PAGE_COPY = {
  members: {
    title: "Members",
    description: "Team roles control model, tool, and sandbox permissions.",
  },
  keys: {
    title: "Provider Keys",
    description:
      "Shared provider keys are preferred over personal keys inside this team.",
  },
  models: {
    title: "Models",
    description: "Limit which catalog models members can run in this team.",
  },
  audit: {
    title: "Audit",
    description:
      "Team administration and denied-action events. Owners and admins only.",
  },
} as const;

export function TeamSettingsClient({
  teamId,
  teamSlug,
  section,
}: {
  teamId: string;
  teamSlug: string;
  section: "members" | "keys" | "models" | "audit";
}) {
  const actions = useTeamSettingsActions(teamId);
  const {
    status,
    busyKey,
    membersData,
    membersError,
    keysError,
    modelsError,
    catalog,
    canManageMembers,
    canManageIcon,
    canManageKeys,
    canManageModels,
    configuredProviders,
    keysData,
    ownerTransferCandidates,
    inviteEmail,
    setInviteEmail,
    inviteRole,
    setInviteRole,
    keyInputs,
    setKeyInputs,
    restrictModels,
    setRestrictModels,
    selectedModels,
    setSelectedModels,
    nextOwnerUserId,
    setNextOwnerUserId,
    iconInputRef,
    inviteMember,
    updateMemberRole,
    removeMember,
    transferOwnership,
    uploadTeamIcon,
    removeTeamIcon,
    mutateInvite,
    saveProviderKey,
    deleteProviderKey,
    saveModelAllowlist,
  } = actions;

  const teamName = membersData?.team.name ?? teamSlug;
  const copy = PAGE_COPY[section];
  const canSaveModels = section === "models" && canManageModels;
  // The phone chrome's action is memoized per the shell chrome contract.
  const savePhoneAction = useMemo(
    () =>
      canSaveModels ? (
        <SaveModelAllowlistButton
          short
          busyKey={busyKey}
          saveModelAllowlist={saveModelAllowlist}
        />
      ) : null,
    [canSaveModels, busyKey, saveModelAllowlist]
  );
  const phoneAction =
    section === "members" && canManageMembers
      ? INVITE_PHONE_ACTION
      : savePhoneAction;

  return (
    <Page narrow className="app-set-page">
      <PageHead
        title={copy.title}
        description={
          membersData
            ? `${membersData.team.name} · ${copy.description}`
            : copy.description
        }
        actions={
          canSaveModels ? (
            <SaveModelAllowlistButton
              busyKey={busyKey}
              saveModelAllowlist={saveModelAllowlist}
            />
          ) : undefined
        }
        phoneAction={phoneAction}
      />

      {status && (
        <SettingsNote
          role="status"
          lead={<SettingsStatus tone="info" />}
          className="mt-4"
        >
          {status}
        </SettingsNote>
      )}

      {section === "members" && (
        <SettingsSection titleId="team-icon-label">
          <SettingsCard>
            <SettingsRow
              nowrap
              labelId="team-icon-label"
              lead={
                <SettingsAvatar
                  name={teamName}
                  src={membersData?.team.iconUrl}
                  icon={scopeInitial(teamName)}
                  size="lg"
                />
              }
              label="Team icon"
              description="PNG, JPG, WEBP, or GIF · up to 2 MB · square works best."
              end={
                canManageIcon ? (
                  <>
                    <input
                      ref={iconInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void uploadTeamIcon(file);
                      }}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busyKey === "icon"}
                      onClick={() => iconInputRef.current?.click()}
                    >
                      {busyKey === "icon"
                        ? "Uploading…"
                        : membersData?.team.iconUrl
                          ? "Replace"
                          : "Upload"}
                    </Button>
                    {membersData?.team.iconUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="max-lg:w-7 max-lg:has-[>svg]:px-0"
                        disabled={busyKey === "icon"}
                        onClick={() => void removeTeamIcon()}
                      >
                        {/* An icon on a phone so the caption keeps room. */}
                        <Trash aria-hidden className="size-3.5 lg:hidden" />
                        <span className="max-lg:sr-only">Remove</span>
                      </Button>
                    )}
                  </>
                ) : undefined
              }
            />
          </SettingsCard>
        </SettingsSection>
      )}

      {section === "members" && (
        <MembersTabContent
          membersData={membersData}
          membersError={membersError}
          canManageMembers={canManageMembers}
          busyKey={busyKey}
          inviteEmail={inviteEmail}
          setInviteEmail={setInviteEmail}
          inviteRole={inviteRole}
          setInviteRole={setInviteRole}
          inviteMember={inviteMember}
          updateMemberRole={updateMemberRole}
          removeMember={removeMember}
          mutateInvite={mutateInvite}
          nextOwnerUserId={nextOwnerUserId}
          setNextOwnerUserId={setNextOwnerUserId}
          ownerTransferCandidates={ownerTransferCandidates}
          transferOwnership={transferOwnership}
        />
      )}

      {section === "members" && <TeamJoinSettings teamId={teamId} />}

      {section === "keys" && (
        <>
          <KeysTabContent
            keysError={keysError}
            canManageKeys={canManageKeys}
            busyKey={busyKey}
            configuredProviders={configuredProviders}
            keys={keysData?.keys}
            keyInputs={keyInputs}
            setKeyInputs={setKeyInputs}
            saveProviderKey={saveProviderKey}
            deleteProviderKey={deleteProviderKey}
          />
          <TeamApiKeyAccessSection teamId={teamId} />
        </>
      )}

      {section === "models" && (
        <>
          <ModelsTabContent
            modelsError={modelsError}
            canManageModels={canManageModels}
            busyKey={busyKey}
            restrictModels={restrictModels}
            setRestrictModels={setRestrictModels}
            selectedModels={selectedModels}
            setSelectedModels={setSelectedModels}
            catalog={catalog}
            saveModelAllowlist={saveModelAllowlist}
          />
          <DecisionChecksSection
            endpoint={`/api/teams/${teamId}/decision-checks`}
            audience="team"
          />
        </>
      )}

      {section === "audit" &&
        (canManageMembers ? (
          <AuditTabContent
            key={teamId}
            teamId={teamId}
            members={membersData?.members ?? []}
          />
        ) : (
          <SettingsNote
            role="status"
            lead={<SettingsStatus tone="neutral" />}
            className="mt-7"
          >
            {membersError
              ? "Unable to load team permissions."
              : membersData
                ? "Only a team owner or admin can view the audit log."
                : "Loading team permissions…"}
          </SettingsNote>
        ))}
    </Page>
  );
}
