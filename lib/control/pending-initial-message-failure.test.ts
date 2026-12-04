import { describe, expect, it } from "vitest";
import {
  FIRST_MESSAGE_FAILURE,
  failPendingInitialMessage,
  pendingInitialMessageError,
  type PendingInitialMessage,
} from "./pending-initial-message";
import {
  ModelNotEnabledError,
  modelNotEnabledMessage,
} from "@/lib/models/model-not-enabled";

const DISABLED = "openai/gpt-5.2";

function draft(
  overrides: Partial<PendingInitialMessage> = {}
): PendingInitialMessage {
  return {
    missionId: "session-1",
    text: "Fix the flaky test",
    options: {
      model: DISABLED,
      permissions: "Skip Permissions",
      mode: "run",
      files: [],
    },
    ...overrides,
  };
}

describe("first message failures", () => {
  it("should show the server's message when the first message names a model that is not enabled", () => {
    const failed = failPendingInitialMessage(
      draft(),
      new ModelNotEnabledError(DISABLED)
    );

    expect(failed.failed).toBe(true);
    expect(pendingInitialMessageError(failed, "session-1")).toBe(
      modelNotEnabledMessage(DISABLED)
    );
  });

  it("should keep the server's message when the rejection crossed the chat transport", () => {
    // The transport rebuilds the error from the response body, so the
    // message it carries is the server's, not one derived from the id.
    const rejection = new ModelNotEnabledError(null, "Server copy");

    expect(
      pendingInitialMessageError(
        failPendingInitialMessage(draft(), rejection),
        "session-1"
      )
    ).toBe("Server copy");
  });

  it("should show the generic first-message failure for an unknown error", () => {
    for (const error of [
      new Error("model_not_enabled"),
      new Error("Failed to fetch"),
      undefined,
    ]) {
      expect(
        pendingInitialMessageError(
          failPendingInitialMessage(draft(), error),
          "session-1"
        )
      ).toBe(FIRST_MESSAGE_FAILURE);
    }
  });

  it("should drop an earlier rejection when a later attempt fails for another reason", () => {
    const rejected = failPendingInitialMessage(
      draft(),
      new ModelNotEnabledError(DISABLED)
    );

    expect(
      pendingInitialMessageError(
        failPendingInitialMessage(rejected, new Error("Failed to fetch")),
        "session-1"
      )
    ).toBe(FIRST_MESSAGE_FAILURE);
  });

  it("should keep the keep-tab-open and missing-files warnings beside a model rejection", () => {
    const rejection = new ModelNotEnabledError(DISABLED);
    const unsaved = failPendingInitialMessage(
      draft({ recoveryUnavailable: true }),
      rejection
    );
    const missingFiles = failPendingInitialMessage(
      draft({ attachmentsMissing: true }),
      rejection
    );

    expect(pendingInitialMessageError(unsaved, "session-1")).toBe(
      `${modelNotEnabledMessage(DISABLED)} We could not save this draft. Keep this tab open. Retry sends your text and files.`
    );
    expect(pendingInitialMessageError(missingFiles, "session-1")).toBe(
      `${modelNotEnabledMessage(DISABLED)} We could not load some files. Retry sends your saved text and available files.`
    );
  });

  it("should show nothing for a draft that has not failed or belongs to another session", () => {
    const rejected = failPendingInitialMessage(
      draft(),
      new ModelNotEnabledError(DISABLED)
    );

    expect(pendingInitialMessageError(draft(), "session-1")).toBeNull();
    expect(pendingInitialMessageError(rejected, "session-2")).toBeNull();
    expect(pendingInitialMessageError(null, "session-1")).toBeNull();
  });

  it("should keep the recovery copy for drafts restored after a reload", () => {
    expect(
      pendingInitialMessageError(
        draft({ failed: true, recovered: true }),
        "session-1"
      )
    ).toBe("We saved your first message. Retry sends it again.");
    expect(
      pendingInitialMessageError(
        draft({ failed: true, recoveryUnavailable: true }),
        "session-1"
      )
    ).toBe(
      `${FIRST_MESSAGE_FAILURE}. We could not save this draft. Keep this tab open. Retry sends your text and files.`
    );
  });
});
