import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { GRID_MAX_EDIT_MESSAGE_LENGTH, gridEditProblemOfIssue, validateGridEditValue } from "../edit-problem";

/** The problem a schema finds with a value. */
function problemOf(
  schema: z.ZodType<string | number | boolean | null | readonly string[]>,
  value: string | number | boolean | null | readonly string[],
) {
  return validateGridEditValue(value, { schema });
}

describe("validating an edit", () => {
  it("passes a value with no rule, or one every rule accepts", () => {
    expect(validateGridEditValue("a", {})).toBeNull();
    expect(validateGridEditValue("abc", { schema: z.string().min(2), validate: () => null })).toBeNull();
  });

  it("turns a schema's built-in checks into codes the label packs say", () => {
    expect(problemOf(z.string().min(1), "")).toEqual({ code: "required" });
    expect(problemOf(z.string().min(3), "ab")).toEqual({ code: "too-short", minimum: 3 });
    expect(problemOf(z.string().max(3), "abcd")).toEqual({ code: "too-long", maximum: 3 });
    expect(problemOf(z.number().min(0), -1)).toEqual({ code: "too-small", minimum: 0, inclusive: true });
    expect(problemOf(z.number().gt(0), 0)).toEqual({ code: "too-small", minimum: 0, inclusive: false });
    expect(problemOf(z.number().max(10), 11)).toEqual({ code: "too-big", maximum: 10, inclusive: true });
    expect(problemOf(z.array(z.string()).min(1), [])).toEqual({ code: "too-few", minimum: 1 });
    expect(problemOf(z.array(z.string()).max(1), ["a", "b"])).toEqual({ code: "too-many", maximum: 1 });
    expect(problemOf(z.number().int(), 1.5)).toEqual({ code: "not-whole" });
    expect(problemOf(z.string(), null)).toEqual({ code: "required" });
    expect(problemOf(z.string(), 3)).toEqual({ code: "invalid" });
    expect(problemOf(z.email(), "nope")).toEqual({ code: "invalid-format" });
    expect(problemOf(z.enum(["a", "b"]), "c")).toEqual({ code: "invalid-option" });
    expect(problemOf(z.number().multipleOf(5), 3)).toEqual({ code: "invalid" });
  });

  it("keeps a refinement's and a function's own words, trimmed and bounded", () => {
    expect(
      problemOf(
        z.string().refine((text) => text !== "x", "Not x"),
        "x",
      ),
    ).toEqual({ code: "custom", message: "Not x" });
    expect(validateGridEditValue(1, { validate: () => "  Too late  " })).toEqual({ code: "custom", message: "Too late" });
    expect(validateGridEditValue(1, { validate: () => " " })).toEqual({ code: "invalid" });
    const long = validateGridEditValue(1, { validate: () => "x".repeat(GRID_MAX_EDIT_MESSAGE_LENGTH + 10) });
    expect(long).toEqual({ code: "custom", message: "x".repeat(GRID_MAX_EDIT_MESSAGE_LENGTH) });
  });

  it("says a built-in check in the schema's own words when it gives some, as the contract's title does", () => {
    const title = z.string().trim().min(1, { error: "Enter a title" }).max(5, { error: "Too long a title" });
    expect(problemOf(title, "  ")).toEqual({ code: "custom", message: "Enter a title" });
    expect(problemOf(title, "abcdefg")).toEqual({ code: "custom", message: "Too long a title" });
    expect(problemOf(z.string().trim().min(1), "  ")).toEqual({ code: "required" });
    expect(validateGridEditValue(null, { schema: title })).toEqual({ code: "custom", message: "Enter a title" });
    expect(validateGridEditValue(null, { schema: z.string().min(1) })).toEqual({ code: "required" });
  });

  it("checks the schema before the function", () => {
    expect(validateGridEditValue("", { schema: z.string().min(1), validate: () => "never asked" })).toEqual({ code: "required" });
  });

  it("reads a size issue with no inclusiveness as inclusive, and an empty refinement as a plain refusal", () => {
    expect(
      gridEditProblemOfIssue({ code: "too_small", origin: "number", minimum: 1, input: 0, message: "", path: [] }, 0),
    ).toEqual({
      code: "too-small",
      minimum: 1,
      inclusive: true,
    });
    expect(gridEditProblemOfIssue({ code: "too_big", origin: "number", maximum: 1, input: 2, message: "", path: [] }, 2)).toEqual(
      {
        code: "too-big",
        maximum: 1,
        inclusive: true,
      },
    );
    expect(gridEditProblemOfIssue({ code: "custom", input: 0, message: "", path: [] }, 0)).toEqual({ code: "invalid" });
  });
});
