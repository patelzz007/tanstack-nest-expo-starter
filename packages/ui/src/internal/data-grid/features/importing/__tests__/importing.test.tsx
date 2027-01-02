import type { GridPage, GridQuery } from "@repo/contracts";
import {
  type CommitBatch,
  type CommitOutcome,
  createMemoryGridWarnings,
  gridOk,
  type GridLoadError,
  type GridQueryPort,
  type GridResult,
  type ImportCommitter,
  type ImportField,
  textImportParser,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table/data-table";
import { importing } from "@repo/ui/internal/data-grid/features/importing/importing";
import type { ImportingOptions } from "@repo/ui/internal/data-grid/features/importing/importing-options";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";

const schema = z.object({ title: z.string().min(1) });
type Todo = z.output<typeof schema>;
interface Row {
  readonly id: string;
  readonly title: string;
}

const FIELDS: readonly ImportField[] = [{ id: "title", label: "Title", type: "text", required: true }];
const COLUMNS: readonly DataTableColumnDef<Row>[] = [{ accessorKey: "title", header: "Title" }];
/** A row's id. */
const idOf = (row: Row): string => row.id;

/** A committer that saves every record, or fails when `fails` says so. */
function committer(fails = false): ImportCommitter<Todo> & { readonly batches: CommitBatch<Todo>[] } {
  const batches: CommitBatch<Todo>[] = [];
  return {
    supportsAtomic: true,
    batches,
    commit: (batch: CommitBatch<Todo>): Promise<CommitOutcome> => {
      batches.push(batch);
      return Promise.resolve(
        fails ? { kind: "failed", message: "Offline", retryable: false } : { kind: "committed", rejected: [] },
      );
    },
  };
}

/** The feature's options over a committer, parsing text on the page. */
function options(onImport: ImportCommitter<Todo>, overrides: Partial<ImportingOptions<Todo>> = {}): ImportingOptions<Todo> {
  return { schema, fields: FIELDS, onImport, parsers: [textImportParser()], timeZone: "UTC", ...overrides };
}

/** A port that counts its loads. */
function countingPort(): GridQueryPort<Row> & { readonly loads: GridQuery[] } {
  const loads: GridQuery[] = [];
  return {
    loads,
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    load: (query: GridQuery): Promise<GridResult<GridPage<Row>, GridLoadError>> => {
      loads.push(query);
      return Promise.resolve(gridOk({ rows: [{ id: "1", title: "Milk" }], total: 1, nextCursor: null }));
    },
  };
}

/** Imports one CSV row through the dialog and waits for `result`. */
async function importOne(user: UserEvent, result: string): Promise<void> {
  await user.click(screen.getByRole("button", { name: "Import" }));
  const dialog = await screen.findByRole("dialog", { name: "Import records" });
  await user.upload(
    within(dialog).getByLabelText("File to import"),
    new File(["Title\nBread\n"], "todos.csv", { type: "text/csv" }),
  );
  await user.click(await within(dialog).findByRole("button", { name: "Import 1 row" }));
  expect(await within(dialog).findByText(result)).toBeInTheDocument();
}

describe("importing", () => {
  it("puts its button at the toolbar's end and reports the options it had to correct once", () => {
    const warnings = createMemoryGridWarnings();
    const feature = importing(options(committer(), { keyFields: ["nope"] }));
    expect(feature.id).toBe("importing");
    expect(feature.tableFeatures).toEqual({});
    render(
      <ServedDataTable rows={[]} columns={COLUMNS} getRowId={idOf} aria-label="Todos" warnings={warnings} features={[feature]} />,
    );
    expect(screen.getByRole("button", { name: "Import" })).toBeInTheDocument();
    expect(warnings.list().map((warning) => warning.subject)).toEqual(["importing.keyFields"]);
  });

  it("reads a server table again after records are saved", async () => {
    const user = userEvent.setup();
    const port = countingPort();
    const saving = committer();
    render(
      <DataTable source={port} columns={COLUMNS} getRowId={idOf} aria-label="Todos" features={[importing(options(saving))]} />,
    );
    await screen.findByText("Milk");
    const before = port.loads.length;
    await importOne(user, "Imported 1 record.");
    expect(saving.batches.map((batch) => batch.records.map((record) => record.record))).toEqual([[{ title: "Bread" }]]);
    await waitFor(() => expect(port.loads.length).toBeGreaterThan(before));
  });

  it("does not read a server table again when nothing was saved", async () => {
    const user = userEvent.setup();
    const port = countingPort();
    render(
      <DataTable
        source={port}
        columns={COLUMNS}
        getRowId={idOf}
        aria-label="Todos"
        features={[importing(options(committer(true)))]}
      />,
    );
    await screen.findByText("Milk");
    const before = port.loads.length;
    await importOne(user, "Offline");
    expect(port.loads).toHaveLength(before);
  });

  it("leaves local rows to the consumer's committer, and passes axe", async () => {
    const user = userEvent.setup();
    const saving = committer();
    const { container } = render(
      <ServedDataTable
        rows={[{ id: "1", title: "Milk" }]}
        columns={COLUMNS}
        getRowId={idOf}
        aria-label="Todos"
        features={[importing(options(saving))]}
      />,
    );
    expect(await accessibilityViolations(container)).toEqual([]);
    await importOne(user, "Imported 1 record.");
    expect(saving.batches).toHaveLength(1);
  });
});
