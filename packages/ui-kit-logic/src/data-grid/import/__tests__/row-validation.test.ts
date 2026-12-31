import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import type { DocumentValue } from "../../export/document-value";
import type { ImportProgress } from "../../ports/import-ports";
import type { ImportField, ResolvedMapping } from "../column-mapping";
import { coerceCell, importKey, validateRows, type ImportDefinition } from "../row-validation";
import { CONTACT_FIELDS, ContactSchema, parsedTable, type Contact } from "./import-fixtures";

const OPTIONS = { number: { decimal: "." }, timeZone: "UTC" } satisfies { number: { decimal: "." }; timeZone: string };
const TEXT: ImportField = { id: "t", label: "T", type: "text" };
const NUMBER: ImportField = { id: "n", label: "N", type: "number", required: true };
const BOOLEAN: ImportField = { id: "b", label: "B", type: "boolean" };
const DATE: ImportField = { id: "d", label: "D", type: "date" };

/** A text value. */
function text(value: string): DocumentValue {
  return { kind: "text", text: value };
}

describe("coerceCell", () => {
  it("writes any scalar as text", () => {
    expect(coerceCell({ kind: "number", number: 1.5 }, TEXT, OPTIONS)).toEqual({ ok: true, value: "1.5" });
    expect(coerceCell({ kind: "boolean", boolean: true }, TEXT, OPTIONS)).toEqual({ ok: true, value: "true" });
    expect(coerceCell({ kind: "date", epochMs: 0 }, TEXT, OPTIONS)).toEqual({ ok: true, value: "1970-01-01T00:00:00.000Z" });
    expect(coerceCell(text("a"), TEXT, OPTIONS)).toEqual({ ok: true, value: "a" });
  });

  it("reads numbers, booleans and dates from typed values or text", () => {
    expect(coerceCell({ kind: "number", number: 3 }, NUMBER, OPTIONS)).toEqual({ ok: true, value: 3 });
    expect(coerceCell(text("1,000"), NUMBER, OPTIONS)).toEqual({ ok: true, value: 1000 });
    expect(coerceCell({ kind: "boolean", boolean: false }, BOOLEAN, OPTIONS)).toEqual({ ok: true, value: false });
    expect(coerceCell({ kind: "number", number: 1 }, BOOLEAN, OPTIONS)).toEqual({ ok: true, value: true });
    expect(coerceCell({ kind: "number", number: 0 }, BOOLEAN, OPTIONS)).toEqual({ ok: true, value: false });
    expect(coerceCell(text("yes"), BOOLEAN, OPTIONS)).toEqual({ ok: true, value: true });
    expect(coerceCell({ kind: "date", epochMs: 5 }, DATE, OPTIONS)).toEqual({ ok: true, value: 5 });
    expect(coerceCell(text("2027-01-01"), DATE, OPTIONS)).toEqual({ ok: true, value: Date.UTC(2027, 0, 1) });
    expect(coerceCell({ kind: "formula", formula: "1+1", result: { kind: "number", number: 2 } }, NUMBER, OPTIONS)).toEqual({
      ok: true,
      value: 2,
    });
  });

  it("refuses values of the wrong type, with a message naming the value", () => {
    expect(coerceCell(text("abc"), NUMBER, OPTIONS)).toEqual({
      ok: false,
      code: "not-a-number",
      message: '"abc" is not a number.',
    });
    expect(coerceCell({ kind: "boolean", boolean: true }, NUMBER, OPTIONS)).toMatchObject({ code: "not-a-number" });
    expect(coerceCell({ kind: "number", number: 2 }, BOOLEAN, OPTIONS)).toEqual({
      ok: false,
      code: "not-a-boolean",
      message: '"2" is not yes or no.',
    });
    expect(coerceCell(text("x"), DATE, OPTIONS)).toMatchObject({ code: "not-a-date" });
    expect(coerceCell({ kind: "number", number: 3 }, DATE, OPTIONS)).toMatchObject({ code: "not-a-date" });
  });

  it("treats empty and blank as null, refused for a required field, and never evaluates a formula", () => {
    expect(coerceCell({ kind: "empty" }, TEXT, OPTIONS)).toEqual({ ok: true, value: null });
    expect(coerceCell(text("  "), DATE, OPTIONS)).toEqual({ ok: true, value: null });
    expect(coerceCell({ kind: "empty" }, NUMBER, OPTIONS)).toEqual({ ok: false, code: "required", message: '"N" is required.' });
    expect(coerceCell({ kind: "formula", formula: "A1*2", result: { kind: "empty" } }, TEXT, OPTIONS)).toEqual({
      ok: false,
      code: "formula-without-value",
      message: "The formula =A1*2 has no calculated value in the file.",
    });
  });
});

describe("importKey", () => {
  it("joins key values so that different values never collide", () => {
    expect(importKey(["a", 1, null, true])).toBe("a\u001F1\u001F\u001Ftrue");
    expect(importKey(["a,b"])).not.toBe(importKey(["a", "b"]));
  });
});

const MAPPING: ResolvedMapping = new Map([
  ["email", 0],
  ["name", 1],
  ["age", 2],
  ["active", null],
  ["joinedAt", null],
]);

const DEFINITION: ImportDefinition<Contact> = {
  fields: CONTACT_FIELDS,
  schema: ContactSchema,
  keyFields: ["email"],
  existingKeys: new Set([importKey(["taken@example.com"])]),
};

const TABLE = parsedTable(
  ["Email", "Name", "Age"],
  [
    ["ada@example.com", "Ada", "36"],
    ["not-an-email", "Bob", "x"],
    ["ada@example.com", "Ada again", "1"],
    ["taken@example.com", "Old", "2"],
    ["grace@example.com", "Grace", "-1"],
    ["", "Nobody", "3"],
    ["linus@example.com"],
  ],
);

describe("validateRows", () => {
  it("validates each row with the consumer's schema and finds duplicates in the file and among existing records", async () => {
    const result = await validateRows(TABLE, MAPPING, DEFINITION);
    expect(result.kind === "validated" && result.valid).toEqual([
      { sourceRow: 2, record: { email: "ada@example.com", name: "Ada", age: 36, active: null, joinedAt: null } },
      { sourceRow: 8, record: { email: "linus@example.com", name: null, age: null, active: null, joinedAt: null } },
    ]);
    expect(result.kind === "validated" && result.errors.map((error) => [error.sourceRow, error.fieldId, error.code])).toEqual([
      [3, "age", "not-a-number"],
      [4, null, "duplicate-key"],
      [5, null, "duplicate-existing"],
      [6, "age", "invalid"],
      [7, "email", "required"],
    ]);
    expect(result.kind === "validated" && result.errors.at(1)?.message).toBe("Row 2 has the same key.");
  });

  it("reports schema issues on the whole row, and needs no key fields", async () => {
    const definition: ImportDefinition<{ readonly a: string }> = {
      fields: [{ id: "a", label: "A", type: "text" }],
      schema: z.object({ a: z.string() }).refine((record) => record.a !== "bad", "The row is bad."),
    };
    const table = parsedTable(["A"], [["bad"], ["good"], ["good"]]);
    const result = await validateRows(table, new Map([["a", 0]]), definition);
    expect(result.kind === "validated" && result.valid.length).toBe(2);
    expect(result.kind === "validated" && result.errors).toEqual([
      { sourceRow: 2, fieldId: null, code: "invalid", message: "The row is bad." },
    ]);
  });

  it("reads a key field the definition lacks as empty, so every later row repeats the first key", async () => {
    const result = await validateRows(TABLE, MAPPING, { ...DEFINITION, keyFields: ["nope"], existingKeys: undefined });
    expect(result.kind === "validated" && result.valid.map((row) => row.sourceRow)).toEqual([2]);
  });

  it("runs in batches with progress and a yield between them", async () => {
    const progress: ImportProgress[] = [];
    let yields = 0;
    await validateRows(TABLE, MAPPING, DEFINITION, {
      batchSize: 3,
      onProgress: (step: ImportProgress) => progress.push(step),
      yieldToHost: (): Promise<void> => {
        yields += 1;
        return Promise.resolve();
      },
    });
    expect(progress.map((step) => step.done)).toEqual([3, 6, 7]);
    expect(yields).toBe(3);
  });

  it("stops at a cancel between batches, and after the last one", async () => {
    const controller = new AbortController();
    const cancelled = await validateRows(TABLE, MAPPING, DEFINITION, {
      batchSize: 2,
      signal: controller.signal,
      onProgress: () => controller.abort(),
    });
    expect(cancelled).toEqual({ kind: "cancelled", processed: 2 });
    const late = new AbortController();
    const atEnd = await validateRows(TABLE, MAPPING, DEFINITION, { signal: late.signal, onProgress: () => late.abort() });
    expect(atEnd).toEqual({ kind: "cancelled", processed: 7 });
  });

  it("reads mapped columns a short row lacks as empty, and dates in the definition's zone", async () => {
    const definition: ImportDefinition<{ readonly d: number | null }> = {
      fields: [DATE],
      schema: z.object({ d: z.number().nullable() }),
      timeZone: "Asia/Kuala_Lumpur",
      number: { decimal: "," },
    };
    const table = parsedTable(["D"], [["2027-01-01 01:00"], []]);
    const result = await validateRows(table, new Map([["d", 0]]), definition);
    expect(result.kind === "validated" && result.valid.map((row) => row.record.d)).toEqual([Date.UTC(2026, 11, 31, 17), null]);
  });
});
