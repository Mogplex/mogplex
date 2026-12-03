"use client"

import { useCallback, useState, type ClipboardEvent } from "react"
import {
  Attachment,
  AttachmentInfo,
  AttachmentPreview,
  AttachmentRemove,
  Attachments,
  getAttachmentLabel,
} from "@/components/ai-elements/attachments"
import {
  appendControlComposerFiles,
  type ControlComposerFile,
} from "@/components/control/control-attachments"
import { useControlFileDrop } from "@/components/control/use-control-file-drop"

/** Files on the clipboard: copied files and pasted image data alike. */
export function clipboardFiles(event: ClipboardEvent<HTMLElement>): File[] {
  return Array.from(event.clipboardData.items).flatMap((item) => {
    const file = item.kind === "file" ? item.getAsFile() : null
    return file ? [file] : []
  })
}

/**
 * The composer's pending attachments. Reading, the count and size checks, and
 * drag-and-drop are Control's (`readControlComposerFiles`, `useControlFileDrop`),
 * so both composers accept the same files.
 */
export function useFlowAssistantAttachments(disabled: boolean) {
  const [files, setFiles] = useState<ControlComposerFile[]>([])
  const [error, setError] = useState<string | null>(null)
  const { isDraggingFiles, addFiles, dropZoneProps } = useControlFileDrop({
    disabled,
    existingCount: files.length,
    onAttachments: useCallback(
      (attachments: ControlComposerFile[]) => setFiles((current) => appendControlComposerFiles(current, attachments)),
      [],
    ),
    onError: setError,
  })

  const onPaste = useCallback(
    (event: ClipboardEvent<HTMLElement>) => {
      const pasted = clipboardFiles(event)
      if (pasted.length === 0) return
      // Text paste stays native; only files are taken over.
      event.preventDefault()
      void addFiles(pasted)
    },
    [addFiles],
  )

  const remove = useCallback((id: string) => {
    setFiles((current) => current.filter((file) => file.id !== id))
    setError(null)
  }, [])

  const clear = useCallback(() => {
    setFiles([])
    setError(null)
  }, [])

  return { files, setFiles, error, isDraggingFiles, addFiles, dropZoneProps, onPaste, remove, clear }
}

export function FlowAssistantAttachmentList({
  files,
  onRemove,
}: {
  files: ControlComposerFile[]
  onRemove?: (id: string) => void
}) {
  if (files.length === 0) return null
  return (
    <Attachments variant="inline" data-testid="flow-assistant-attachments" className="gap-1.5">
      {files.map((file) => (
        <Attachment
          key={file.id}
          data={file}
          onRemove={onRemove ? () => onRemove(file.id) : undefined}
          data-testid="flow-assistant-attachment"
          className="h-7 max-w-52 cursor-default gap-1.5 rounded-[4px] bg-card pr-1 text-[12px] font-normal text-foreground hover:bg-card"
        >
          <AttachmentPreview />
          <AttachmentInfo />
          <AttachmentRemove
            label={`Remove ${getAttachmentLabel(file)}`}
            className="size-5 text-muted-foreground opacity-100 hover:text-foreground"
          />
        </Attachment>
      ))}
    </Attachments>
  )
}
