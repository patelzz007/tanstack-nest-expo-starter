import type { GridPage, GridQuery } from "@repo/contracts";
import {
  type ExportFile,
  gridOk,
  type GridLoadError,
  type GridQueryPort,
  type GridResult,
  type ServerExportRequest,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table/data-table";
import { columnVisibility } from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility";
import { expanding } from "@repo/ui/internal/data-grid/features/expanding/expanding";
import type { DataTableServerExport } from "@repo/ui/internal/data-grid/features/exporting/export-plan";
import { DEFAULT_EXPORT_WRITER_LOADERS } from "@repo/ui/internal/data-grid/features/exporting/export-writers";
import { DEFAULT_EXPORT_FORMATS, exporting } from "@repo/ui/internal/data-grid/features/exporting/exporting";
import { DEFAULT_EXPORTING_LABELS } from "@repo/ui/internal/data-grid/features/exporting/exporting-labels";
import { pagination } from "@repo/ui/internal/data-grid/features/pagination/pagination";
import { rowSelection } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../../test/axe";
import { ServedDataTable } from "../../../../../../test/served-data-table";
import { memorySink } from "./export-fixtures";

interface Todo {
  readonly id: string;
  readonly title: string;
  readonly secret: string;
}

const TODOS: readonly Todo[] = [
  { id: "1", title: "Buy milk", secret: "s1" },
  { id: "2", title: "Walk the dog", secret: "s2" },
  { id: "3", title: "File taxes", secret: "s3" },
];
const COLUMNS: readonly DataTableColumnDef<Todo>[] = [
  { accessorKey: "title", header: "Title" },
  { accessorKey: "secret", header: "Secret", meta: { access: "hidden" } },
];
/** A todo's id. */
const idOf = (todo: Todo): string => todo.id;

/** The text of a saved file. */
function textOf(file: ExportFile | undefined): string {
  return new TextDecoder().decode(file?.bytes).replace(/^\uFEFF/u, "");
}

/** Opens the CSV dialog from the single "Export as CSV" button. */
async function openCsv(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Export as CSV" }));
  return screen.findByRole("dialog");
}

/** A port that answers every query with the first two todos and a total of 40. */
function countingPort(): GridQueryPort<Todo> & { readonly queries: GridQuery[] } {
  const queries: GridQuery[] = [];
  return {
    queries,
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    load: (query: GridQuery): Promise<GridResult<GridPage<Todo>, GridLoadError>> => {
      queries.push(query);
      return Promise.resolve(gridOk({ rows: TODOS.slice(0, 2), total: 40, nextCursor: null }));
    },
  };
}

/** A task with its steps as sub-rows. */
interface Task {
  readonly id: string;
  readonly title: string;
  readonly secret: string;
  readonly steps?: readonly Task[];
}

const TASKS: readonly Task[] = [
  {
    id: "p1",
    title: "Move house",
    secret: "s",
    steps: [
      { id: "p1-1", title: "Pack", secret: "s" },
      { id: "p1-2", title: "Book a van", secret: "s" },
    ],
  },
  { id: "p2", title: "Paint the fence", secret: "s" },
];
const TASK_COLUMNS: readonly DataTableColumnDef<Task>[] = [{ accessorKey: "title", header: "Title" }];

/** The rows of a JSON export: each id with its depth. */
function jsonRows(file: ExportFile | undefined): readonly { readonly id: string; readonly depth: number }[] {
  const parsed: { readonly rows: readonly { readonly id: string; readonly depth: number }[] } = JSON.parse(textOf(file));
  return parsed.rows.map((row) => ({ id: row.id, depth: row.depth }));
}

describe("exporting", () => {
  it("exports a tree's open sub-rows under their parents, each with its own id and its depth", async () => {
    const user = userEvent.setup();
    const sink = memorySink();
    render(
      <ServedDataTable
        rows={TASKS}
        columns={TASK_COLUMNS}
        getRowId={(task: Task): string => task.id}
        getSubRows={(task: Task): readonly Task[] | undefined => task.steps}
        aria-label="Tasks"
        features={[expanding(), rowSelection(), exporting({ formats: ["json"], sink, title: "tasks" })]}
      />,
    );
    await user.click(screen.getByRole("button", { name: /^Expand .*Move house/u }));
    await user.click(screen.getByRole("button", { name: "Export as JSON" }));
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("radio", { name: "This page (4 rows)" })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
    expect(jsonRows(sink.files.at(0))).toEqual([
      { id: "p1", depth: 0 },
      { id: "p1-1", depth: 1 },
      { id: "p1-2", depth: 1 },
      { id: "p2", depth: 0 },
    ]);

    const van = document.querySelector<HTMLElement>('tr[data-row-id="p1-2"]');
    if (van === null) throw new Error("no open sub-row");
    await user.click(within(van).getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Export as JSON" }));
    dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: /^Selected rows/u }));
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(2));
    expect(jsonRows(sink.files.at(1))).toEqual([{ id: "p1-2", depth: 0 }]);
  });

  it("carries every format and the English copy by default, and puts its menu at the toolbar's end", () => {
    const feature = exporting();
    expect(feature.id).toBe("exporting");
    expect(feature.tableFeatures).toEqual({});
    expect(feature.config?.exporting).toEqual({ formats: DEFAULT_EXPORT_FORMATS, labels: DEFAULT_EXPORTING_LABELS });
    expect(exporting({ labels: { menu: "Exporter" } }).config?.exporting?.labels.menu).toBe("Exporter");
    expect(feature.slots?.toolbarEnd).toBeDefined();
  });

  it("exports the page on screen and the selected rows, never a column the person may not see", async () => {
    const user = userEvent.setup();
    const sink = memorySink();
    render(
      <ServedDataTable
        rows={TODOS}
        columns={COLUMNS}
        getRowId={idOf}
        aria-label="Todos"
        initialState={{ pagination: { kind: "offset", pageIndex: 0, pageSize: 2 } }}
        features={[
          pagination(),
          rowSelection(),
          exporting({ formats: ["csv"], sink, title: "todos", loaders: DEFAULT_EXPORT_WRITER_LOADERS }),
        ]}
      />,
    );
    let dialog = await openCsv(user);
    expect(within(dialog).getByRole("radio", { name: "Selected rows (0 rows)" })).toHaveAttribute("data-disabled");
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
    expect(textOf(sink.files.at(0))).toBe("Title\r\nBuy milk\r\nWalk the dog");
    expect(sink.files.at(0)?.name).toBe("todos.csv");

    await user.click(screen.getByRole("checkbox", { name: "Select row 2" }));
    dialog = await openCsv(user);
    await user.click(within(dialog).getByRole("radio", { name: "Selected rows (1 row)" }));
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(2));
    expect(textOf(sink.files.at(1))).toBe("Title\r\nWalk the dog");
    expect(textOf(sink.files.at(1))).not.toContain("Secret");
  });

  it("offers no selected rows when the grid cannot select, and exports shown or every permitted column", async () => {
    const user = userEvent.setup();
    const sink = memorySink();
    const columns: readonly DataTableColumnDef<Todo>[] = [
      { accessorKey: "title", header: "Title" },
      { accessorKey: "id", header: "Id" },
    ];
    render(
      <ServedDataTable
        rows={TODOS}
        columns={columns}
        getRowId={idOf}
        aria-label="Todos"
        initialState={{ columnVisibility: { id: false } }}
        features={[columnVisibility(), exporting({ formats: ["csv"], sink, columns: { id: { type: "text" } } })]}
      />,
    );
    const dialog = await openCsv(user);
    expect(within(dialog).queryByRole("radio", { name: /Selected rows/u })).toBeNull();
    await user.click(within(dialog).getByRole("radio", { name: "Every column you may see (2)" }));
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
    expect(textOf(sink.files.at(0))).toBe("Title,Id\r\nBuy milk,1\r\nWalk the dog,2\r\nFile taxes,3");
  });

  it("sends every matching row of a server table to the consumer's server export, with the grid's query", async () => {
    const user = userEvent.setup();
    const sink = memorySink();
    const port = countingPort();
    const serverExport = vi.fn<DataTableServerExport>((request: ServerExportRequest<GridQuery>) =>
      Promise.resolve({
        kind: "file",
        file: { name: request.fileName, mediaType: "text/csv", bytes: new TextEncoder().encode("all") },
      }),
    );
    render(
      <DataTable
        source={port}
        columns={COLUMNS}
        getRowId={idOf}
        aria-label="Todos"
        features={[exporting({ formats: ["csv"], sink, serverExport })]}
      />,
    );
    await screen.findByText("Buy milk");
    const dialog = await openCsv(user);
    await user.click(within(dialog).getByRole("radio", { name: "Every matching row (40 rows)" }));
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
    const request = serverExport.mock.calls.at(0)?.at(0);
    expect(request?.query).toEqual(port.queries.at(-1));
    expect(request?.columnIds).toEqual(["title"]);
  });

  it("passes axe with its menu in the toolbar", async () => {
    const { container } = render(
      <ServedDataTable rows={TODOS} columns={COLUMNS} getRowId={idOf} aria-label="Todos" features={[exporting()]} />,
    );
    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
