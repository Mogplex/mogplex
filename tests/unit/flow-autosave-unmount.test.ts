import assert from "node:assert/strict";
import test from "node:test";
import { useFlowAutosave } from "../../components/panes/flows-pane/use-flow-autosave";
import {
  serializePersistedFlowDraft,
  type FlowDraftSnapshot,
} from "../../lib/flows/editor";
import type { PersistFlowOptions } from "../../components/panes/flows-pane/types";
import { installControlHookDom } from "../support/control-hook-dom";
import { makeDraft } from "./helpers/flows-editor-fixtures";

type HookProps = {
  draft: FlowDraftSnapshot;
  dirty: boolean;
  saving: boolean;
};

function withNotes(notes: string): FlowDraftSnapshot {
  return { ...makeDraft(), notes };
}

async function renderAutosave(
  initial: HookProps,
  persistFlow: (options?: PersistFlowOptions) => Promise<boolean>,
  attemptSignature: string | null = null
) {
  const { renderHook } = await import("@testing-library/react");
  const autosaveAttemptSignatureRef = { current: attemptSignature };
  const view = renderHook(
    (props: HookProps) =>
      useFlowAutosave({
        hasFlow: true,
        draft: props.draft,
        dirty: props.dirty,
        saving: props.saving,
        publishing: false,
        // Longer than any test: the debounce never fires on its own.
        delayMs: 60_000,
        persistFlow,
        autosaveTimeoutRef: { current: null },
        autosaveAttemptSignatureRef,
        setSaveStatus: () => {},
      }),
    { initialProps: initial }
  );
  return { view, autosaveAttemptSignatureRef };
}

test("should save an edit still inside the debounce window when the pane unmounts", async () => {
  const cleanup = installControlHookDom();
  const saved: Array<string | undefined> = [];
  try {
    const { view } = await renderAutosave(
      { draft: withNotes("pending edit"), dirty: true, saving: false },
      async (options) => {
        saved.push(options?.snapshot?.notes);
        return true;
      }
    );
    view.unmount();
    assert.deepEqual(saved, ["pending edit"]);
  } finally {
    cleanup();
  }
});

test("should save an edit typed while an earlier save was in flight when the pane unmounts", async () => {
  const cleanup = installControlHookDom();
  const saved: Array<string | undefined> = [];
  try {
    // The in-flight save recorded its own signature; the newer edit differs.
    const { view } = await renderAutosave(
      { draft: withNotes("first"), dirty: true, saving: true },
      async (options) => {
        saved.push(options?.snapshot?.notes);
        return true;
      },
      serializePersistedFlowDraft(withNotes("first"))
    );
    view.rerender({
      draft: withNotes("typed during save"),
      dirty: true,
      saving: true,
    });
    view.unmount();
    assert.deepEqual(saved, ["typed during save"]);
  } finally {
    cleanup();
  }
});

test("should not save again when the latest draft was already attempted or is clean", async () => {
  const cleanup = installControlHookDom();
  const saved: Array<string | undefined> = [];
  const persist = async (options?: PersistFlowOptions) => {
    saved.push(options?.snapshot?.notes);
    return true;
  };
  try {
    const attempted = await renderAutosave(
      { draft: withNotes("saved"), dirty: true, saving: true },
      persist,
      serializePersistedFlowDraft(withNotes("saved"))
    );
    attempted.view.unmount();
    const clean = await renderAutosave(
      { draft: withNotes("clean"), dirty: false, saving: false },
      persist
    );
    clean.view.unmount();
    assert.deepEqual(saved, []);
  } finally {
    cleanup();
  }
});

test("should write the newer draft after an in-flight autosave settles", async () => {
  const cleanup = installControlHookDom();
  const events: string[] = [];
  let releaseFirst = () => {};
  try {
    const { act, renderHook } = await import("@testing-library/react");
    const autosaveAttemptSignatureRef = { current: null as string | null };
    const persistFlow = (options?: PersistFlowOptions) => {
      const notes = options?.snapshot?.notes ?? "";
      events.push(`start:${notes}`);
      if (options?.snapshot) {
        autosaveAttemptSignatureRef.current = serializePersistedFlowDraft(
          options.snapshot
        );
      }
      if (notes !== "first") return Promise.resolve(true);
      return new Promise<boolean>((resolve) => {
        releaseFirst = () => {
          events.push("end:first");
          resolve(true);
        };
      });
    };
    const view = renderHook(
      (props: HookProps) =>
        useFlowAutosave({
          hasFlow: true,
          draft: props.draft,
          dirty: props.dirty,
          saving: props.saving,
          publishing: false,
          delayMs: 0,
          persistFlow,
          autosaveTimeoutRef: { current: null },
          autosaveAttemptSignatureRef,
          setSaveStatus: () => {},
        }),
      {
        initialProps: { draft: withNotes("first"), dirty: true, saving: false },
      }
    );
    // Let the zero-delay debounce start the first save.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    view.rerender({ draft: withNotes("second"), dirty: true, saving: true });
    view.unmount();
    assert.deepEqual(events, ["start:first"]);
    await act(async () => {
      releaseFirst();
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    assert.deepEqual(events, ["start:first", "end:first", "start:second"]);
  } finally {
    cleanup();
  }
});
