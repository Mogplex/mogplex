"use client";

import { useState, useCallback, useRef } from "react";
import {
  ArrowUp,
  Page,
  Plus,
  ShieldCheck,
  ShieldXmark,
  Xmark,
} from "iconoir-react";
import { Button } from "@/components/ui/button";
import { useModels } from "@/hooks/use-models";
import { ControlErrorBanner } from "./control-load-state";
import { fetchWithActiveTeam } from "@/components/active-scope-provider";
import { MISSION_PERMISSION_OPTIONS } from "@/lib/control/types";
import type { Repo } from "@/lib/types";
import {
  defaultProjectChoice,
  deriveProjectName,
  repoProjectName,
} from "@/lib/control/session-project";
import { ParallelLanesControl } from "./parallel/parallel-lanes-control";
import type { NewSessionSendOptions } from "./parallel/use-parallel-launch";
import { ModelChip } from "./model-chip";
import { ControlPermissionsNote } from "./permissions-note";
import {
  appendControlComposerFiles,
  consumeControlFileInput,
  type ControlComposerFile,
} from "./control-attachments";
import { useControlFileDrop } from "./use-control-file-drop";
import { useSkillSuggestionMenu } from "./skill-suggestions";
import { ModeChip } from "./plan/mode-chip";
import type { ControlSessionMode } from "@/lib/control/session-plan";
import { NewProjectFields, NewProjectStatus } from "./new-project-fields";
import { ProjectCombobox } from "./project-combobox";
import { ProjectHelper } from "./project-helper";
import {
  LAST_GITHUB_OWNER_KEY,
  useNewProjectTarget,
} from "./use-new-project-target";

const NEW_PROJECT = "new";
/** Availability states that permit creating the project. */
const CREATABLE_AVAILABILITY = new Set(["available", "unverified"]);

type Props = {
  repos: Repo[];
  reposLoading?: boolean;
  /**
   * Repo the picker follows until the user changes it. Reactive on purpose:
   * repos load async, so the resolved id can arrive after first render.
   */
  preferredRepoId?: string | null;
  /** When each repo last had a session, for the project helper line. */
  lastSessionAt?: ReadonlyMap<string, string>;
  onCreate: (
    text: string,
    project: string,
    repoId: string | null,
    options: NewSessionSendOptions,
    createdRepo?: Repo
  ) => Promise<boolean>;
};

export function NewMissionComposer({
  repos,
  reposLoading = false,
  preferredRepoId,
  lastSessionAt,
  onCreate,
}: Props) {
  const [text, setText] = useState("");
  // null = untouched: follow the preferred repo, else the default (favorite/
  // first repo, or "new" when no repos are connected).
  const [choice, setChoice] = useState<string | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [projectError, setProjectError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [permissionsIdx, setPermissionsIdx] = useState(0); // Default: Skip Permissions
  const [mode, setMode] = useState<ControlSessionMode>("run");
  const [files, setFiles] = useState<ControlComposerFile[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { modelIds, defaultModelId, isLoading: modelsLoading, error: modelsError, mutate: mutateModels } = useModels("control");
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [laneModels, setLaneModels] = useState<Array<string | null>>([null]);
  const { isDraggingFiles, addFiles, dropZoneProps } = useControlFileDrop({
    existingCount: files.length,
    onAttachments: useCallback(
      (attachments: ControlComposerFile[]) =>
        setFiles((current) => appendControlComposerFiles(current, attachments)),
      []
    ),
    onError: setAttachmentError,
  });
  // The user's pick wins; until then follow the account default, same as
  // the conversation composer.
  const modelId = selectedModel ?? defaultModelId ?? modelIds[0] ?? null;

  const selectedRepoId =
    reposLoading ? null : choice ?? preferredRepoId ?? defaultProjectChoice(repos);
  const selectedRepo = repos.find((repo) => repo.id === selectedRepoId) ?? null;
  const effectiveNewProjectName =
    newProjectName.trim() || deriveProjectName(text);
  const {
    ownerTargets,
    ownerLogin,
    setOwnerLogin,
    ownersLoading,
    ownersError,
    ownersAction,
    ownersNotice,
    availability,
    nameValidation,
    requireAuthorization,
  } = useNewProjectTarget({
    enabled: selectedRepoId === NEW_PROJECT,
    name: effectiveNewProjectName,
  });

  const hasMissionInput = Boolean(text.trim() || files.length > 0);
  const newProjectBlocked =
    selectedRepoId === NEW_PROJECT &&
    (ownersLoading ||
      !ownerLogin ||
      !nameValidation.ok ||
      !CREATABLE_AVAILABILITY.has(availability));
  const submitDisabled = !hasMissionInput || newProjectBlocked || submitting || reposLoading || modelsLoading || !modelId;

  const cyclePermissions = useCallback(() => {
    setPermissionsIdx((i) => (i + 1) % MISSION_PERMISSION_OPTIONS.length);
  }, []);

  const handleSubmit = useCallback(async () => {
    if (submitDisabled) return;
    setProjectError(null);
    setSubmitting(true);

    // Every session is tied to a project: the selected repo, or a new project
    // named explicitly (falling back to a slug derived from the mission).
    const repo = repos.find((r) => r.id === selectedRepoId);
    const options: NewSessionSendOptions = {
      model: modelId,
      permissions: MISSION_PERMISSION_OPTIONS[permissionsIdx],
      mode,
      files,
      laneModels,
    };

    try {
      let createdRepo: Repo | undefined;
      if (!repo) {
        if (!nameValidation.ok) return;
        const response = await fetchWithActiveTeam("/api/github/repos", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            owner_login: ownerLogin,
            name: nameValidation.name,
          }),
        });
        const data = (await response.json()) as Repo & {
          error?: string;
          authorize_url?: string;
        };
        if (!response.ok && data.authorize_url) {
          // The grant lapsed after the picker loaded; offer authorization.
          requireAuthorization(ownerLogin);
          return;
        }
        if (!response.ok) {
          throw new Error(data.error || "Failed to create repository");
        }
        createdRepo = data;
        window.localStorage.setItem(LAST_GITHUB_OWNER_KEY, ownerLogin);
      }

      const targetRepo = repo ?? createdRepo;
      const created = await onCreate(
        text.trim(),
        targetRepo ? repoProjectName(targetRepo) : effectiveNewProjectName,
        targetRepo?.id ?? null,
        options,
        createdRepo
      );
      if (created) {
        setText("");
        setFiles([]);
      } else if (createdRepo) {
        setChoice(createdRepo.id);
        setProjectError(
          "Repository created, but the session could not start. Try again."
        );
      }
    } catch (error) {
      setProjectError(
        error instanceof Error ? error.message : "Failed to create repository"
      );
    } finally {
      setSubmitting(false);
    }
  }, [
    effectiveNewProjectName,
    files,
    laneModels,
    mode,
    modelId,
    nameValidation,
    onCreate,
    ownerLogin,
    permissionsIdx,
    repos,
    requireAuthorization,
    selectedRepoId,
    submitDisabled,
    text,
  ]);

  const skillMenu = useSkillSuggestionMenu({
    value: text,
    onChange: setText,
    repoId: selectedRepoId,
  });
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (skillMenu.handleKeyDown(e)) return;
      if (e.key === "Enter" && !e.shiftKey && !submitDisabled) {
        e.preventDefault();
        void handleSubmit();
      }
    },
    [handleSubmit, skillMenu, submitDisabled]
  );

  const skipPermissions =
    MISSION_PERMISSION_OPTIONS[permissionsIdx] === "Skip Permissions";

  return (
    <div className="control-new">
      <ControlErrorBanner message={modelsError ? "We could not load models. Try again." : null} onRetry={() => { void mutateModels().catch(() => undefined); }} />
      <div className="control-new-inner">
        {/* Controls on one row, status on its own full-width row: keeping the
            status inside the row made the new-project block taller than the
            project select and knocked the two out of alignment. */}
        <div className="flex flex-col gap-1">
          <div data-testid="control-project-row" className="control-new-project">
            <label htmlFor="control-project">Project</label>
            <ProjectCombobox
              loading={reposLoading}
              repos={repos}
              value={selectedRepoId}
              newProjectValue={NEW_PROJECT}
              onValueChange={(nextChoice, projectName) => {
                setChoice(nextChoice);
                if (projectName) setNewProjectName(projectName);
              }}
            />
            {selectedRepoId === NEW_PROJECT ? (
              <NewProjectFields
                ownerTargets={ownerTargets}
                ownerLogin={ownerLogin}
                onOwnerChange={setOwnerLogin}
                ownersLoading={ownersLoading}
                name={newProjectName}
                onNameChange={setNewProjectName}
                namePlaceholder={deriveProjectName(text)}
                availability={availability}
              />
            ) : selectedRepo ? (
              <ProjectHelper branch={selectedRepo.default_branch} lastSessionAt={lastSessionAt?.get(selectedRepo.id)} />
            ) : null}
            {/* Phones put the model beside the project, as the board's two selects. */}
            <span className="control-new-model">
              <ModelChip modelId={modelId} modelIds={modelIds} onSelect={setSelectedModel} disabled={false} loading={modelsLoading} />
            </span>
          </div>
          {selectedRepoId === NEW_PROJECT ? (
            <NewProjectStatus
              ownerLogin={ownerLogin}
              ownersError={ownersError}
              ownersAction={ownersAction}
              ownersNotice={ownersNotice}
              nameValidation={nameValidation}
              availability={availability}
            />
          ) : null}
        </div>

        <div
          data-testid="control-new-mission-dropzone"
          data-dragging={isDraggingFiles ? "true" : "false"}
          {...dropZoneProps}
          className="control-composer"
        >
          {isDraggingFiles ? (
            <div className="control-drop-note">Drop images or files to attach</div>
          ) : null}
          {skillMenu.element}
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything or run a command..."
            rows={4}
            className="control-composer-input"
            autoFocus
          />

          {files.length > 0 && (
            <div className="control-composer-files">
              {files.map((file) => (
                <span key={file.id} className="app-chip control-file-chip">
                  <Page strokeWidth={1.6} aria-hidden="true" />
                  <span className="truncate">
                    {file.filename ?? file.mediaType}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${file.filename ?? "attachment"}`}
                    onClick={() =>
                      setFiles((current) =>
                        current.filter((item) => item !== file)
                      )
                    }
                  >
                    <Xmark className="size-3.5" strokeWidth={2} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="control-composer-opts">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="control-icon-btn"
              aria-label="Attach file"
              title="Attach file"
            >
              <Plus className="size-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="sr-only"
              onChange={async (event) => {
                const selectedFiles = consumeControlFileInput(
                  event.currentTarget
                );
                await addFiles(selectedFiles);
              }}
            />
            <button
              type="button"
              onClick={cyclePermissions}
              title="Tool permissions"
              aria-describedby={skipPermissions ? undefined : "control-permissions-note"}
              className={`control-chip ${skipPermissions ? "text-accent-amber" : "text-accent-blue"}`}
            >
              {skipPermissions ? (
                <ShieldXmark strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <ShieldCheck strokeWidth={1.6} aria-hidden="true" />
              )}
              {MISSION_PERMISSION_OPTIONS[permissionsIdx]}
            </button>
            <span className="control-opts-model">
              <ModelChip
                modelId={modelId}
                modelIds={modelIds}
                onSelect={setSelectedModel}
                disabled={false}
                loading={modelsLoading}
              />
            </span>
            <ModeChip mode={mode} plan={null} onChange={setMode} />
            <div className="control-composer-end">
              <Button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={submitDisabled}
              >
                <ArrowUp strokeWidth={2.2} aria-hidden="true" />
                {submitting ? "Creating project…" : laneModels.length > 1 ? `Start ${laneModels.length} sessions` : "Start session"}
              </Button>
            </div>
          </div>
          <div className="control-composer-lanes">
            <ParallelLanesControl laneModels={laneModels} onChange={setLaneModels} modelId={modelId} modelIds={modelIds} modelsLoading={modelsLoading} disabled={submitting} />
          </div>
          <ControlPermissionsNote permissions={MISSION_PERMISSION_OPTIONS[permissionsIdx]} />
          {attachmentError ? (
            <p className="control-composer-error">{attachmentError}</p>
          ) : null}
          {projectError ? (
            <p className="control-composer-error">{projectError}</p>
          ) : null}
        </div>

        <p className="control-hint">
          Enter to submit · Shift+Enter for a new line · ⌘K opens search
        </p>
      </div>
    </div>
  );
}
