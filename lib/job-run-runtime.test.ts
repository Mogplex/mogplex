import { describe, expect, it } from "vitest";
import {
  isFinalTriggerRunStatus,
  type TriggerRunStatus,
} from "@/lib/job-run-runtime";

// Keyed by the SDK's status type: a status added in an SDK upgrade fails
// typecheck here until the test says whether it is final.
// Final states per https://trigger.dev/docs/runs#final-states.
const expectedFinal: Record<TriggerRunStatus, boolean> = {
  PENDING_VERSION: false,
  QUEUED: false,
  DEQUEUED: false,
  DELAYED: false,
  EXECUTING: false,
  WAITING: false,
  COMPLETED: true,
  CANCELED: true,
  FAILED: true,
  CRASHED: true,
  SYSTEM_FAILURE: true,
  EXPIRED: true,
  TIMED_OUT: true,
};

describe("isFinalTriggerRunStatus", () => {
  it.each(Object.entries(expectedFinal))(
    "should classify %s as final=%s when the SDK reports it",
    (status, isFinal) => {
      expect(isFinalTriggerRunStatus(status)).toBe(isFinal);
    }
  );

  it("should treat INTERRUPTED as final when an API passes the engine status through", () => {
    expect(isFinalTriggerRunStatus("INTERRUPTED")).toBe(true);
  });

  it("should treat an unknown status as live when it is not a known final status", () => {
    expect(isFinalTriggerRunStatus("SOMETHING_NEW")).toBe(false);
  });
});
