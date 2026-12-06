import { describe, expect, it } from "vitest";
import { envDraftStatus, envRequestNotice } from "./env-panel-text";

describe("envDraftStatus", () => {
  it("should count named variables and the empty ones", () => {
    expect(
      envDraftStatus([
        { key: "A", value: "1" },
        { key: "B", value: "" },
        { key: " ", value: "" },
      ])
    ).toBe("2 variables · 1 empty");
  });

  it("should leave out the empty note when every value is set", () => {
    expect(envDraftStatus([{ key: "A", value: "1" }])).toBe("1 variable");
  });
});

describe("envRequestNotice", () => {
  it("should name the variable and the session that asked", () => {
    const notice = envRequestNotice(
      ["RESEND_API_KEY"],
      "Rotate Resend API key in preview"
    );
    expect(notice && notice.lead + notice.names + notice.rest).toBe(
      "Control asked for RESEND_API_KEY in Rotate Resend API key in preview. The session continues once it is saved."
    );
  });

  it("should list several names without a session title", () => {
    const notice = envRequestNotice(["A", "B", "C"]);
    expect(notice && notice.lead + notice.names + notice.rest).toBe(
      "Control asked for A, B and C. The session continues once they are saved."
    );
  });

  it("should have no notice once nothing requested is empty", () => {
    expect(envRequestNotice([], "Session")).toBeNull();
  });
});
