"use client"

import { useId, type ReactNode } from "react"
import { Asterisk, GitMerge, Plus, Trash } from "iconoir-react"
import { Field, SelectField } from "@/components/kit/controls"
import { eventLabel } from "@/lib/flows/graph"
import {
  FLOW_STARTER_TEMPLATES,
  type FlowStarterTemplateId,
} from "@/lib/flows/templates"
import type { PersonalFlowTemplate } from "@/lib/types"
import { FLOW_STARTER_TEMPLATE_ICONS } from "./constants"
import type { Installation } from "./types"
import { installationAccountTypeLabel, installationAccountLabel } from "./start-filter-fields"

export interface TemplatePickerHeaderProps {
  installations: Installation[]
  createInstallationId: string
  onCreateInstallationChange: (value: string) => void
  createRepositoryOptions: Array<{ full_name: string }>
  createRepository: string
  onCreateRepositoryChange: (value: string) => void
}

export function TemplatePickerHeader({
  installations,
  createInstallationId,
  onCreateInstallationChange,
  createRepositoryOptions,
  createRepository,
  onCreateRepositoryChange,
}: TemplatePickerHeaderProps) {
  return (
    <div className="shrink-0 border-b border-[var(--line)] px-4 py-3">
      <div className="text-[13px] font-medium text-[var(--text-1)]">
        Start from a working graph
      </div>
      <p className="mt-0.5 text-xs text-[var(--text-3)]">
        Every starter is an editable draft. Nothing runs until you publish it.
      </p>
      {installations && installations.length > 1 ? (
        <Field label="Create in" className="mt-3">
          <SelectField
            value={createInstallationId}
            onChange={(event) => {
              onCreateInstallationChange(event.target.value)
              onCreateRepositoryChange("all")
            }}
            className="w-full [&>select]:w-full"
          >
            {installations.map((installation) => (
              <option key={installation.installation_id} value={String(installation.installation_id)}>
                {`${installationAccountLabel(installation)} · ${installationAccountTypeLabel(installation.account_type)}`}
              </option>
            ))}
          </SelectField>
        </Field>
      ) : null}
      {createRepositoryOptions.length > 0 ? (
        <Field label="Target repository" className="mt-3">
          <SelectField
            value={createRepository}
            onChange={(event) => onCreateRepositoryChange(event.target.value)}
            className="w-full [&>select]:w-full"
          >
            <option value="all">All repositories</option>
            {createRepositoryOptions.map((repository) => (
              <option key={repository.full_name} value={repository.full_name}>
                {repository.full_name}
              </option>
            ))}
          </SelectField>
        </Field>
      ) : null}
    </div>
  )
}

/** 12px sentence-case label over one group of picker rows; `id` names the group. */
function PickerLabel({ id, children, meta }: { id: string; children: ReactNode; meta?: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-3 pt-1 pb-1 text-xs text-[var(--text-3)]">
      <span id={id}>{children}</span>
      {meta}
    </div>
  )
}

const ROW_CLASS =
  "flex min-w-0 flex-1 items-start gap-2.5 rounded-md px-3 py-2 text-left transition-colors hover:bg-[var(--wash)] focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"

/** Title and trigger on one line, then the description and any setup note. */
function PickerRowText({
  name,
  trigger,
  description,
  note,
}: {
  name: string
  trigger: string
  description: string
  note?: ReactNode
}) {
  return (
    <span className="min-w-0 flex-1">
      <span className="flex items-baseline justify-between gap-3">
        <span data-testid="picker-row-name" className="truncate text-[13px] font-medium text-[var(--text-1)]">{name}</span>
        <span className="shrink-0 text-xs text-[var(--text-3)]">{trigger}</span>
      </span>
      <span className="block text-xs text-[var(--text-3)]">{description}</span>
      {note}
    </span>
  )
}

export interface TemplateSectionProps {
  scope: "team" | "personal"
  templates: PersonalFlowTemplate[]
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
  isCreating: boolean
  createRepository: string
  canDelete: boolean
  onCreateFlow: (template: PersonalFlowTemplate) => void
  onDeleteTemplate: (template: PersonalFlowTemplate) => void
}

export function TemplateSection({
  scope,
  templates,
  hasMore,
  loadingMore,
  onLoadMore,
  isCreating,
  createRepository,
  canDelete,
  onCreateFlow,
  onDeleteTemplate,
}: TemplateSectionProps) {
  const labelId = useId()
  const isTeam = scope === "team"
  const Icon = isTeam ? GitMerge : Asterisk

  return (
    <div role="group" aria-labelledby={labelId} className="border-b border-[var(--line)] p-2">
      <PickerLabel id={labelId} meta={isTeam ? <span>Shared</span> : undefined}>
        {isTeam ? "Team templates" : "Your templates"}
      </PickerLabel>
      {templates.map((template) => {
        const needsRepository = template.requires_repository && createRepository === "all"
        const note =
          template.reconnect.length > 0 ? (
            <span className="mt-0.5 block text-xs text-[var(--warn)]">
              Reconnect {template.reconnect.join(" + ")}
            </span>
          ) : needsRepository ? (
            <span className="mt-0.5 block text-xs text-[var(--text-2)]">Choose a repository</span>
          ) : null
        return (
          <div key={template.id} className="flex items-stretch">
            <button
              type="button"
              data-testid={`flow-${scope}-template-${template.id}`}
              onClick={() => onCreateFlow(template)}
              disabled={isCreating || needsRepository}
              className={ROW_CLASS}
            >
              <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--text-3)]" />
              <PickerRowText
                name={template.name}
                trigger={eventLabel(template.trigger_event)}
                description={template.description || (isTeam ? "Reusable team workflow" : "Reusable personal workflow")}
                note={note}
              />
            </button>
            {canDelete ? (
              <button
                type="button"
                aria-label={`Delete ${template.name} template`}
                onClick={() => onDeleteTemplate(template)}
                className="grid w-8 shrink-0 place-items-center rounded-md text-[var(--text-3)] transition-colors hover:bg-[var(--wash)] hover:text-[var(--bad)]"
              >
                <Trash aria-hidden="true" className="size-3.5" />
              </button>
            ) : null}
          </div>
        )
      })}
      {hasMore ? (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={loadingMore}
          className="mt-1 w-full rounded-md px-3 py-1.5 text-left text-xs text-[var(--text-3)] transition-colors hover:bg-[var(--wash)] hover:text-[var(--text-1)] disabled:opacity-50"
        >
          {loadingMore ? "Loading templates…" : "Load more templates"}
        </button>
      ) : null}
    </div>
  )
}

export interface StarterTemplatesListProps {
  isCreating: boolean
  onCreateFlow: (templateId: FlowStarterTemplateId) => void
}

export function StarterTemplatesList({
  isCreating,
  onCreateFlow,
}: StarterTemplatesListProps) {
  const labelId = useId()
  return (
    <div role="group" aria-labelledby={labelId} className="p-2">
      <PickerLabel id={labelId}>Starters</PickerLabel>
      {FLOW_STARTER_TEMPLATES.map((template) => {
        const TemplateIcon = FLOW_STARTER_TEMPLATE_ICONS[template.id]
        return (
          <button
            key={template.id}
            type="button"
            data-testid={`flow-template-${template.id}`}
            onClick={() => onCreateFlow(template.id)}
            disabled={isCreating}
            className={`${ROW_CLASS} w-full`}
          >
            <TemplateIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--text-3)]" />
            <PickerRowText name={template.name} trigger={eventLabel(template.event)} description={template.description} />
          </button>
        )
      })}
    </div>
  )
}

export interface SaveTemplateButtonProps {
  selectedFlow: { id: string; name: string } | null
  savingTemplate: boolean
  activeTeamId: string | null
  teamTemplatesCanWrite: boolean
  onSaveAsTemplate: () => void
}

export function SaveTemplateButton({
  selectedFlow,
  savingTemplate,
  activeTeamId,
  teamTemplatesCanWrite,
  onSaveAsTemplate,
}: SaveTemplateButtonProps) {
  return (
    <div className="shrink-0 border-t border-[var(--line)] p-2">
      <button
        type="button"
        data-testid="flow-save-personal-template"
        disabled={!selectedFlow || savingTemplate}
        onClick={onSaveAsTemplate}
        className={`${ROW_CLASS} w-full`}
      >
        <Plus aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--text-3)]" />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium text-[var(--text-1)]">Save current as template</span>
          <span className="block text-xs text-[var(--text-3)]">
            {activeTeamId && teamTemplatesCanWrite
              ? "Choose personal or team ownership before saving"
              : "Connections and repository scope are removed"}
          </span>
        </span>
      </button>
    </div>
  )
}
