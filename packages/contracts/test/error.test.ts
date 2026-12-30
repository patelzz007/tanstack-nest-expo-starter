import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { ERROR_STATUS, ErrorCodeSchema, ErrorEnvelopeSchema, toFieldErrors } from "../src/index.js";

const failure = {
  success: false,
  error: { code: "NOT_FOUND", message: "No such todo", fieldErrors: {}, requestId: "req-1" },
};

describe("ErrorEnvelopeSchema", () => {
  it("accepts a failure", () => {
    expect(ErrorEnvelopeSchema.parse(failure)).toEqual(failure);
  });

  it.each([
    ["an unknown code", { ...failure, error: { ...failure.error, code: "OOPS" } }],
    ["a success", { ...failure, success: true }],
    ["an error without a request ID", { success: false, error: { code: "NOT_FOUND", message: "", fieldErrors: {} } }],
  ])("rejects %s", (_reason, response) => {
    expect(ErrorEnvelopeSchema.safeParse(response).success).toBe(false);
  });
});

describe("ERROR_STATUS", () => {
  it.each(ErrorCodeSchema.options)("sends %s with an error status", (code) => {
    expect(ERROR_STATUS[code]).toBeGreaterThanOrEqual(400);
    expect(ERROR_STATUS[code]).toBeLessThan(600);
  });
});

describe("toFieldErrors", () => {
  it("groups messages by the field they are about", () => {
    const schema = z.object({
      body: z.object({
        title: z.string().min(3, "Too short").regex(/^\d+$/, "Digits only"),
        tags: z.array(z.string("Text only")),
      }),
    });
    const { error } = schema.safeParse({ body: { title: "ab", tags: ["a", 1] } });

    expect(error && toFieldErrors(error)).toEqual({
      "body.title": ["Too short", "Digits only"],
      "body.tags[1]": ["Text only"],
    });
  });
});
