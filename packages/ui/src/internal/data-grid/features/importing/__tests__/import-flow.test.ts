import { type ImportField, type ParsedTable, previewImport } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import {
  type ImportFile,
  type ImportFlowEvent,
  type ImportFlowState,
  importMappingIssues,
  importPercent,
  initialImportFlow,
  nextImportFlow,
} from "../import-flow";

const fields: readonly ImportField[] = [
  { id: "title", label: "Title", type: "text", required: true },
  { id: "done", label: "Done", type: "boolean" },
];
const table: ParsedTable = {
  headers: ["Title", "Done"],
  keys: ["Title", "Done"],
  columnTypes: [null, null],
  rows: [
    {
      sourceRow: 2,
      cells: [
        { kind: "text", text: "Milk" },
        { kind: "boolean", boolean: true },
      ],
    },
  ],
};
const file: ImportFile = { name: "todos.csv", table, preview: previewImport(table, fields), warnings: [] };

/** Walks the flow through `events` from the start. */
function walk(...events: ImportFlowEvent<string>[]): ImportFlowState<string> {
  return events.reduce(nextImportFlow<string>, initialImportFlow<string>());
}

describe("nextImportFlow", () => {
  it("reads a file, with progress, into the columns step with the suggested mapping", () => {
    const reading = walk({ type: "read-started", fileName: "todos.csv" });
    expect(reading).toEqual({ step: "reading", fileName: "todos.csv", progress: null });
    const moving = nextImportFlow(reading, { type: "progress", progress: { phase: "reading", done: 1, total: 2 } });
    expect(moving).toMatchObject({ progress: { done: 1 } });
    const mapped = nextImportFlow(moving, { type: "read", file, mode: "atomic" });
    expect(mapped).toEqual({ step: "map", file, choices: { mapping: file.preview.suggestedMapping, mode: "atomic" } });
  });

  it("goes back to choosing with the reason when a read fails, and to a clean choice when it is cancelled", () => {
    const error = { code: "empty-file", message: "The file is empty." };
    expect(walk({ type: "read-started", fileName: "a" }, { type: "read-failed", error })).toEqual({ step: "choose", error });
    expect(walk({ type: "read-started", fileName: "a" }, { type: "cancel" })).toEqual(initialImportFlow());
  });

  it("changes one field's column and the mode on the columns step", () => {
    const mapped = walk(
      { type: "read-started", fileName: "a" },
      { type: "read", file, mode: "atomic" },
      { type: "map-field", fieldId: "done", source: null },
      { type: "set-mode", mode: "partial" },
    );
    expect(mapped).toMatchObject({
      choices: {
        mapping: [
          { fieldId: "title", source: 0 },
          { fieldId: "done", source: null },
        ],
        mode: "partial",
      },
    });
  });

  it("runs, reports progress and finishes; a cancel ends the run as cancelled; a result goes back or runs again", () => {
    const running = walk(
      { type: "read-started", fileName: "a" },
      { type: "read", file, mode: "partial" },
      { type: "run-started" },
      { type: "progress", progress: { phase: "validating", done: 1, total: 1 } },
    );
    expect(running).toMatchObject({ step: "running", progress: { phase: "validating" } });
    const done = nextImportFlow(running, {
      type: "finished",
      result: { kind: "committed", mode: "partial", committed: 1, errors: [] },
    });
    expect(done).toMatchObject({ step: "result", result: { kind: "committed" } });
    expect(nextImportFlow(done, { type: "back-to-mapping" })).toMatchObject({ step: "map" });
    expect(nextImportFlow(done, { type: "run-started" })).toMatchObject({ step: "running", progress: null });
    expect(nextImportFlow(running, { type: "cancel" })).toMatchObject({ step: "result", result: { kind: "cancelled" } });
  });

  it("ignores events that do not fit the step, so a late answer never overwrites a newer state", () => {
    const start = initialImportFlow<string>();
    const late = [
      { type: "progress", progress: { phase: "reading", done: 0, total: null } },
      { type: "read-failed", error: { code: "x", message: "x" } },
      { type: "read", file, mode: "atomic" },
      { type: "map-field", fieldId: "title", source: 1 },
      { type: "set-mode", mode: "partial" },
      { type: "run-started" },
      { type: "finished", result: { kind: "cancelled" } },
      { type: "cancel" },
      { type: "back-to-mapping" },
    ] satisfies ImportFlowEvent<string>[];
    for (const event of late) expect(nextImportFlow(start, event)).toBe(start);
    expect(walk({ type: "read-started", fileName: "a" }, { type: "read", file, mode: "atomic" }, { type: "restart" })).toEqual(
      start,
    );
  });
});

describe("importMappingIssues", () => {
  it("lists a required field with no column, and nothing for a good mapping", () => {
    expect(importMappingIssues(file, { mapping: file.preview.suggestedMapping, mode: "atomic" }, fields)).toEqual([]);
    const issues = importMappingIssues(file, { mapping: [{ fieldId: "title", source: null }], mode: "atomic" }, fields);
    expect(issues.map((issue) => issue.code)).toEqual(["required-unmapped"]);
  });
});

describe("importPercent", () => {
  it("is a whole percentage of a known total, and unknown otherwise", () => {
    expect(importPercent(null)).toBeNull();
    expect(importPercent({ phase: "parsing", done: 3, total: null })).toBeNull();
    expect(importPercent({ phase: "parsing", done: 0, total: 0 })).toBeNull();
    expect(importPercent({ phase: "validating", done: 1, total: 3 })).toBe(33);
    expect(importPercent({ phase: "committing", done: 5, total: 4 })).toBe(100);
  });
});
