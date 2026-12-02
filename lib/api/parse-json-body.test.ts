import { describe, expect, it } from "vitest";
import { parseJsonBody } from "./parse-json-body";

describe("parseJsonBody", () => {
  it("returns the parsed body without changing valid JSON", async () => {
    const request = new Request("http://localhost", {
      method: "POST",
      body: '{"enabled":false,"items":[1,null]}',
    });
    expect(await parseJsonBody<unknown>(request)).toEqual({
      ok: true,
      body: { enabled: false, items: [1, null] },
    });
  });

  it.each(["{", "", "   "])(
    "returns a 400 for invalid JSON %j",
    async (body) => {
      const result = await parseJsonBody<unknown>(
        new Request("http://localhost", { method: "POST", body })
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(400);
        expect(result.response.headers.get("content-type")).toContain(
          "application/json"
        );
        expect(await result.response.json()).toEqual({
          error: "Invalid JSON body.",
        });
      }
    }
  );

  it("returns a safe 400 when the request body cannot be read", async () => {
    const request = new Request("http://localhost", {
      method: "POST",
      body: "{}",
    });
    await request.text();
    const result = await parseJsonBody<unknown>(request);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(400);
      expect(await result.response.json()).toEqual({
        error: "Invalid JSON body.",
      });
    }
  });

  describe("with requireObject", () => {
    it.each(["null", "[]", "[1,2]", '"text"', "7", "true"])(
      "should return a 400 when the body is the non-object JSON %s",
      async (body) => {
        const result = await parseJsonBody<unknown>(
          new Request("http://localhost", { method: "POST", body }),
          { requireObject: true }
        );
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.response.status).toBe(400);
          expect(await result.response.json()).toEqual({
            error: "Request body must be a JSON object.",
          });
        }
      }
    );

    it("should return the parsed body when the body is a JSON object", async () => {
      const result = await parseJsonBody<unknown>(
        new Request("http://localhost", {
          method: "POST",
          body: '{"name":null}',
        }),
        { requireObject: true }
      );
      expect(result).toEqual({ ok: true, body: { name: null } });
    });

    it("should keep the invalid JSON error when the body is not JSON", async () => {
      const result = await parseJsonBody<unknown>(
        new Request("http://localhost", { method: "POST", body: "{" }),
        { requireObject: true }
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(await result.response.json()).toEqual({
          error: "Invalid JSON body.",
        });
      }
    });
  });

  it("should accept a non-object body when requireObject is not set", async () => {
    expect(
      await parseJsonBody<unknown>(
        new Request("http://localhost", { method: "POST", body: "null" })
      )
    ).toEqual({ ok: true, body: null });
  });
});
