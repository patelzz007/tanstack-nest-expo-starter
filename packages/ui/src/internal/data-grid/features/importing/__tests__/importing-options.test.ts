import {
  DEFAULT_ERROR_REPORT_LABELS,
  DEFAULT_IMPORT_LIMITS,
  type ImportCommitter,
  type ImportField,
  POINT_DECIMAL,
  textImportParser,
} from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { DEFAULT_IMPORTING_LABELS } from "../importing-labels";
import { DEFAULT_IMPORT_FORMATS, type ImportingOptions, resolveImportingOptions } from "../importing-options";

const fields: readonly ImportField[] = [
  { id: "title", label: "Title", type: "text", required: true },
  { id: "done", label: "Done", type: "boolean" },
];
const schema = z.object({ title: z.string(), done: z.boolean().nullable() });
type Todo = z.output<typeof schema>;

/** A committer that saves everything. */
function committer(supportsAtomic: boolean): ImportCommitter<Todo> {
  return { supportsAtomic, commit: () => Promise.resolve({ kind: "committed", rejected: [] }) };
}

/** The options with `overrides`. */
function options(overrides: Partial<ImportingOptions<Todo>> = {}): ImportingOptions<Todo> {
  return { schema, fields, onImport: committer(true), ...overrides };
}

describe("resolveImportingOptions", () => {
  it("takes every format in the Web Worker, all or nothing, no keys, the viewer's zone and the English copy by default", () => {
    const { config, warnings } = resolveImportingOptions(options());
    expect(warnings).toEqual([]);
    expect(config).toMatchObject({
      keyFields: [],
      limits: DEFAULT_IMPORT_LIMITS,
      formats: DEFAULT_IMPORT_FORMATS,
      mode: "atomic",
      number: POINT_DECIMAL,
      labels: DEFAULT_IMPORTING_LABELS,
      errorReportLabels: DEFAULT_ERROR_REPORT_LABELS,
    });
    expect(config.parsers.map((parser) => parser.kind)).toEqual(["text", "xlsx", "json"]);
    expect(config.existingKeys().size).toBe(0);
    expect(config.timeZone()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(config.sink()).toHaveProperty("save");
  });

  it("keeps what it is given", () => {
    const parsers = [textImportParser()];
    const keys = new Set(["milk"]);
    const sink = { save: (): Promise<void> => Promise.resolve() };
    const { config, warnings } = resolveImportingOptions(
      options({
        keyFields: ["title"],
        existingKeys: () => keys,
        limits: { maxRows: 10 },
        formats: ["text", "text"],
        mode: "partial",
        number: { decimal: "," },
        timeZone: "Asia/Kuala_Lumpur",
        parsers,
        sink,
        labels: { trigger: "Bring in" },
        errorReportLabels: { title: "Problems" },
      }),
    );
    expect(warnings).toEqual([]);
    expect(config).toMatchObject({
      keyFields: ["title"],
      limits: { maxRows: 10, maxColumns: DEFAULT_IMPORT_LIMITS.maxColumns },
      formats: ["text"],
      mode: "partial",
      number: { decimal: "," },
      parsers,
    });
    expect(config.timeZone()).toBe("Asia/Kuala_Lumpur");
    expect(config.sink()).toBe(sink);
    expect(config.existingKeys()).toBe(keys);
    expect(config.labels.trigger).toBe("Bring in");
    expect(config.errorReportLabels).toMatchObject({ title: "Problems", row: "Row" });
  });

  it("warns and uses a working default for an unknown key field, bad limits, no formats and all or nothing it cannot do", () => {
    const { config, warnings } = resolveImportingOptions(
      options({
        keyFields: ["title", "owner"],
        limits: { maxRows: -1 },
        formats: [],
        mode: "atomic",
        onImport: committer(false),
      }),
    );
    expect(config).toMatchObject({
      keyFields: ["title"],
      limits: DEFAULT_IMPORT_LIMITS,
      formats: DEFAULT_IMPORT_FORMATS,
      mode: "partial",
    });
    expect(warnings.map((warning) => [warning.code, warning.subject])).toEqual([
      ["invalid-option", "importing.keyFields"],
      ["invalid-option", "importing.limits"],
      ["invalid-option", "importing.formats"],
      ["invalid-option", "importing.mode"],
    ]);
    expect(resolveImportingOptions(options({ onImport: committer(false) })).warnings).toEqual([]);
  });

  it("throws when two fields share an id", () => {
    expect(() =>
      resolveImportingOptions(options({ fields: [...fields, { id: "title", label: "Again", type: "text" }] })),
    ).toThrow('Two import fields have the id "title"');
  });
});

describe("DEFAULT_IMPORTING_LABELS", () => {
  it("words counts, names and progress in English", () => {
    const labels = DEFAULT_IMPORTING_LABELS;
    expect(labels.limits("CSV, JSON", 500_000)).toBe("CSV, JSON files, up to 500,000 rows.");
    expect(labels.reading("todos.csv")).toBe("Reading todos.csv");
    expect(labels.progress({ phase: "parsing", done: 0, total: null })).toBe("Reading the rows…");
    expect(labels.progress({ phase: "committing", done: 1200, total: 2000 })).toBe("Saving the records: 1,200 of 2,000");
    expect(labels.previewTitle("todos.csv", 1)).toBe("todos.csv: 1 row");
    expect(labels.previewTitle("todos.csv", 2)).toBe("todos.csv: 2 rows");
    expect(labels.sampleCaption(5, 1200)).toBe("The first 5 of 1,200 rows");
    expect(labels.run(1)).toBe("Import 1 row");
    expect(labels.committed(1)).toBe("Imported 1 record.");
    expect(labels.committed(3)).toBe("Imported 3 records.");
    expect(labels.skipped(2)).toBe("2 rows were not imported.");
    expect(labels.skipped(1)).toBe("1 row was not imported.");
    expect(labels.rejected(1)).toContain("1 row has problems");
    expect(labels.rejected(2)).toContain("2 rows have problems");
    expect(labels.errorRow(4, null, "Duplicate")).toBe("Row 4: Duplicate");
    expect(labels.errorRow(4, "title", "Required")).toBe("Row 4, title: Required");
    expect(labels.moreErrors(30)).toBe("And 30 more in the report.");
    expect(labels.announceCommitted(1)).toBe("Imported 1 record");
    expect(labels.announceCommitted(2)).toBe("Imported 2 records");
  });
});
