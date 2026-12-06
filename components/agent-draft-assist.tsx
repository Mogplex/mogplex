"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useParams } from "next/navigation"
import { getActiveTeamRequestHeaders } from "@/components/active-scope-provider"
import { NavArrowDown } from "iconoir-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { scopedHref } from "@/lib/scoped-href"
import {
  buildAgentModelOptions,
  buildSelectableAgentModelCatalog,
  getDefaultNewAgentModel,
} from "@/lib/agents/model-options"
import { validateAgentInput } from "@/lib/agents/validation"
import type { AIModel } from "@/lib/types"
import type { AgentCategory } from "@/lib/agents/templates"

type AgentDraft = {
  name: string
  description: string
  category: AgentCategory
  system_prompt: string
}

type CurrentDraft = {
  name?: string
  description?: string | null
  category?: string | null
  system_prompt?: string | null
}

type ExistingAgentContext = {
  name?: string
  description?: string
  category?: string | null
}

type Props = {
  mode: "create" | "edit"
  enabledModels: AIModel[]
  modelCatalog: AIModel[]
  defaultModelId?: string | null
  currentDraft?: CurrentDraft
  onApplyDraft: (draft: AgentDraft) => void
}

/** "glm-5.3" from "zai/glm-5.3": the id after its provider prefix. */
export function shortModelId(modelId: string) {
  return modelId.slice(modelId.lastIndexOf("/") + 1)
}

const INVALID_DRAFT_ERROR =
  "The model returned an invalid draft. Try again with a more specific request."

function normalizeExistingDraft(
  currentDraft?: CurrentDraft,
): ExistingAgentContext | null {
  const name = currentDraft?.name?.trim()
  const description = currentDraft?.description?.trim()
  const category = currentDraft?.category?.trim()

  if (!name && !description && !category) {
    return null
  }

  return {
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
    ...(category ? { category } : {}),
  }
}

function parseAgentDraftResponse(responseText: string) {
  const cleaned = responseText
    .replace(/^```json?\s*/, "")
    .replace(/\s*```$/, "")
    .trim()

  try {
    return JSON.parse(cleaned) as AgentDraft
  } catch {
    throw new Error(INVALID_DRAFT_ERROR)
  }
}

export function AgentDraftAssist({
  mode,
  enabledModels,
  modelCatalog,
  defaultModelId,
  currentDraft,
  onApplyDraft,
}: Props) {
  const { scope } = useParams<{ scope: string }>()
  const [request, setRequest] = useState("")
  const [generatorModel, setGeneratorModel] = useState("")
  const [generating, setGenerating] = useState(false)
  const [streamedText, setStreamedText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [appliedDraftName, setAppliedDraftName] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const requestVersionRef = useRef(0)

  const hasEnabledModels = enabledModels.length > 0
  const defaultModel = getDefaultNewAgentModel(enabledModels, defaultModelId)
  const generatorCatalog = buildSelectableAgentModelCatalog(
    enabledModels,
    modelCatalog,
    generatorModel,
  )
  const generatorModelOptions = buildAgentModelOptions(
    generatorCatalog,
    generatorModel,
  )

  useEffect(() => {
    if (defaultModel) {
      setGeneratorModel((previous) => previous || defaultModel)
    }
  }, [defaultModel])

  const generate = useCallback(async () => {
    if (!request.trim() || !generatorModel) return

    abortRef.current?.abort()

    const requestVersion = requestVersionRef.current + 1
    requestVersionRef.current = requestVersion

    setGenerating(true)
    setStreamedText("")
    setError(null)
    setAppliedDraftName(null)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const existingAgent =
        mode === "edit" ? normalizeExistingDraft(currentDraft) : null
      const response = await fetch("/api/agents/generate", {
        method: "POST",
        headers: getActiveTeamRequestHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          description: request.trim(),
          generatorModel,
          existingAgent,
        }),
        signal: controller.signal,
      })

      if (!response.ok || !response.body) {
        if (requestVersion !== requestVersionRef.current) return
        const errorBody = await response.json().catch(() => null) as
          | { error?: string }
          | null
        setError(errorBody?.error || "Unable to draft the agent right now.")
        return
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let accumulated = ""

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        accumulated += decoder.decode(value, { stream: true })
        if (requestVersion === requestVersionRef.current) {
          setStreamedText(accumulated)
        }
      }

      const parsed = parseAgentDraftResponse(accumulated)
      const validationError = validateAgentInput({
        name: parsed.name,
        description: parsed.description,
        category: parsed.category,
        systemPrompt: parsed.system_prompt,
        requireName: true,
      })
      if (requestVersion !== requestVersionRef.current) return
      if (validationError) {
        setError(validationError)
        return
      }

      onApplyDraft(parsed)
      setAppliedDraftName(parsed.name)
      setStreamedText("")
    } catch (caughtError) {
      const error = caughtError as Error
      if (
        error.name !== "AbortError" &&
        requestVersion === requestVersionRef.current
      ) {
        setError(
          error.message === INVALID_DRAFT_ERROR
            ? error.message
            : "Unable to draft the agent right now.",
        )
      }
    } finally {
      if (requestVersion === requestVersionRef.current) {
        setGenerating(false)
        if (abortRef.current === controller) {
          abortRef.current = null
        }
      }
    }
  }, [currentDraft, generatorModel, mode, onApplyDraft, request])

  useEffect(() => () => abortRef.current?.abort(), [])

  const title = mode === "create" ? "Draft with AI" : "Customize with AI"
  const hint =
    mode === "create"
      ? "Describe the agent you want. A draft will fill the fields."
      : "Describe what should change. A draft will update the fields below."
  const placeholder =
    mode === "create"
      ? "e.g. A PR reviewer that catches risky migrations and missing tests"
      : "e.g. Make this agent stricter on Next.js caching mistakes"
  const buttonLabel = mode === "create" ? "Draft with AI" : "Update with AI"

  return (
    <div className="app-field" data-testid="agent-draft-assist">
      <label htmlFor="agent-ai-request" className="app-field-label">{title}</label>
      <div className="flex items-center gap-2 max-lg:flex-wrap">
        <Input
          id="agent-ai-request"
          aria-label="AI request"
          aria-describedby="agent-ai-hint"
          value={request}
          onChange={(event) => setRequest(event.target.value)}
          placeholder={placeholder}
          maxLength={2000}
          disabled={generating}
          enterKeyHint="send"
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault()
              void generate()
            }
          }}
          className="min-w-0 flex-1 text-ellipsis max-lg:basis-full"
        />
        {/* The trigger shows the short model id in mono; the open list keeps full names. */}
        <span className="app-select relative max-w-[160px] max-lg:max-w-none max-lg:flex-1">
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-7 left-2.5 flex items-center truncate font-mono text-xs text-[var(--text-1)]" data-testid="agent-ai-model-label">
            {shortModelId(generatorModel) || "No enabled models"}
          </span>
          <select
            id="agent-ai-model-select"
            aria-label="AI model"
            value={generatorModel}
            onChange={(event) => setGeneratorModel(event.target.value)}
            disabled={generating || generatorModelOptions.length === 0}
            className="text-transparent"
          >
            {generatorModelOptions.length === 0 && (
              <option value="">No enabled models</option>
            )}
            {generatorModelOptions.map((option) => (
              <option key={option.id} value={option.id} className="text-foreground">
                {option.label}
              </option>
            ))}
          </select>
          <NavArrowDown aria-hidden="true" />
        </span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={generate}
          disabled={generating || !request.trim() || !generatorModel}
        >
          {generating ? "Working…" : buttonLabel}
        </Button>
      </div>
      <p id="agent-ai-hint" className="app-field-help">
        {hasEnabledModels ? hint : (
          <>Enable a model first in <a href={scopedHref(scope, "/models/catalog")} className="underline underline-offset-2 hover:text-[var(--text-1)]">Models</a>.</>
        )}
      </p>

      {generating && streamedText && (
        <div className="rounded-lg bg-[var(--wash)] p-2" role="status">
          <div className="mb-1 text-xs text-[var(--text-3)]">Working…</div>
          <pre className="m-0 max-h-[180px] overflow-auto font-mono text-xs whitespace-pre-wrap text-[var(--text-2)]">
            {streamedText}
          </pre>
        </div>
      )}

      {error && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}

      {appliedDraftName && !error && !generating && (
        <p role="status" className="app-field-help">
          Draft applied to the fields for <span className="text-[var(--text-1)]">{appliedDraftName}</span>.
        </p>
      )}
    </div>
  )
}
