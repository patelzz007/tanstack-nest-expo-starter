// The DataTable in the language on screen (#51, plan 12.4): under a `UiKitLabelsProvider` the grid's core copy and
// each feature's words come from the pack; the consumer's own `labels` still win; without a provider, English.

import {
  type CommitOutcome,
  createMemoryGridPreferencesStore,
  type GridBulkActionCommand,
  type GridCommandResult,
  gridRejected,
} from "@repo/ui-kit-logic";
import {
  aggregation,
  DataTable,
  type DataTableColumnDef,
  exporting,
  filterBuilder,
  filterChips,
  grouping,
  importing,
  mobileCards,
  recordsPreset,
  savedFilters,
  savedViews,
  totals,
} from "@repo/ui/components/data-table";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { bulkActions } from "@repo/ui/internal/data-grid/features/bulk-actions/bulk-actions";
import { filtering } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { rowSelection } from "@repo/ui/internal/data-grid/features/row-selection/row-selection";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import type { UiKitLabels } from "@repo/ui/lib/labels/ui-kit-labels";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import { fakeGrid } from "../../../../test/grid-fake";
import { ServedDataTable } from "../../../../test/served-data-table";

interface Invoice {
  readonly id: string;
  readonly number: string;
}

const columns: readonly DataTableColumnDef<Invoice>[] = [{ accessorKey: "number", header: "Number" }];

/** The invoice id of a row. */
const idOf = (invoice: Invoice): string => invoice.id;

/** `node` under the language pack `labels`. */
function inLanguage(labels: UiKitLabels, node: React.ReactNode): React.JSX.Element {
  return <UiKitLabelsProvider labels={labels}>{node}</UiKitLabelsProvider>;
}

describe("DataTable's core copy", () => {
  it("is the pack's under a provider", () => {
    render(
      inLanguage(UI_KIT_LANGUAGE_PACKS.ms, <ServedDataTable rows={[]} columns={columns} getRowId={idOf} aria-label="Invois" />),
    );
    expect(screen.getByRole("cell", { name: UI_KIT_LANGUAGE_PACKS.ms.dataGrid.grid.empty })).toBeInTheDocument();
  });

  it("keeps the consumer's own words over the pack's", () => {
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS["zh-Hans"],
        <ServedDataTable rows={[]} columns={columns} getRowId={idOf} aria-label="发票" labels={{ empty: "还没有发票" }} />,
      ),
    );
    expect(screen.getByRole("cell", { name: "还没有发票" })).toBeInTheDocument();
  });

  it("is English without a provider", () => {
    render(<ServedDataTable rows={[]} columns={columns} getRowId={idOf} aria-label="Invoices" />);
    expect(screen.getByRole("cell", { name: "No rows" })).toBeInTheDocument();
  });
});

const invoices: readonly Invoice[] = [
  { id: "a", number: "INV-1" },
  { id: "b", number: "INV-2" },
];

const FEATURES = recordsPreset({ mobileCards: false });

describe("DataTable's features", () => {
  it("speak the pack's words: the search, the sort hint, the selection and the pager", async () => {
    const pack = UI_KIT_LANGUAGE_PACKS.ms.dataGrid;
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS.ms,
        <ServedDataTable rows={invoices} columns={columns} getRowId={idOf} aria-label="Invois" features={FEATURES} />,
      ),
    );
    expect(screen.getByRole("searchbox", { name: pack.globalSearch.label })).toBeInTheDocument();
    const table = screen.getByRole("grid", { name: "Invois" });
    expect(within(table).getByRole("button", { name: `Number, ${pack.sorting.sortHint}` })).toBeInTheDocument();
    expect(within(table).getByRole("checkbox", { name: pack.rowSelection.selectPage })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: pack.pagination.navigation })).toBeInTheDocument();

    fireEvent.click(within(table).getByRole("button", { name: `Number, ${pack.sorting.sortHint}` }));
    await act(async (): Promise<void> => {
      await Promise.resolve();
    });
    expect(screen.getByText(pack.sorting.sorted("Number", "asc", 1, 1))).toBeInTheDocument();
  });

  it("follow a change of language and keep the state", () => {
    const view = (language: "ms" | "zh-Hans"): React.JSX.Element =>
      inLanguage(
        UI_KIT_LANGUAGE_PACKS[language],
        <ServedDataTable rows={invoices} columns={columns} getRowId={idOf} aria-label="Invois" features={FEATURES} />,
      );
    const { rerender } = render(view("ms"));
    fireEvent.click(screen.getByRole("checkbox", { name: UI_KIT_LANGUAGE_PACKS.ms.dataGrid.rowSelection.selectRow("a") }));

    rerender(view("zh-Hans"));

    const chinese = UI_KIT_LANGUAGE_PACKS["zh-Hans"].dataGrid;
    expect(screen.getByRole("searchbox", { name: chinese.globalSearch.label })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: chinese.rowSelection.selectRow("a") })).toBeChecked();
  });

  it("keep a consumer's own words over the pack's", () => {
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS.ta,
        <ServedDataTable
          rows={invoices}
          columns={columns}
          getRowId={idOf}
          aria-label="Invoices"
          features={recordsPreset({ mobileCards: false, globalSearch: { labels: { label: "Find an invoice" } } })}
        />,
      ),
    );
    expect(screen.getByRole("searchbox", { name: "Find an invoice" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: UI_KIT_LANGUAGE_PACKS.ta.dataGrid.pagination.navigation })).toBeInTheDocument();
  });
});

interface Order {
  readonly id: string;
  readonly region: string;
  readonly amount: number;
}

const orders: readonly Order[] = [
  { id: "1", region: "North", amount: 100 },
  { id: "2", region: "North", amount: 50 },
  { id: "3", region: "South", amount: 20 },
];

describe("DataTable's analytics", () => {
  it("name the group control, the group counts and the grand total in the pack's words", () => {
    const pack = UI_KIT_LANGUAGE_PACKS.ms.dataGrid;
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS.ms,
        <DataTable
          analyticsSource={fakeGrid(orders).analytics}
          columns={[
            { accessorKey: "region", header: "Region" },
            { accessorKey: "amount", header: "Amount" },
          ]}
          getRowId={(order: Order): string => order.id}
          aria-label="Pesanan"
          features={[grouping(), aggregation({ measures: [{ column: "amount", aggregations: ["sum"] }] }), totals()]}
          initialAnalyticsState={{ grouping: [{ column: "region" }] }}
        />,
      ),
    );
    expect(screen.getByRole("button", { name: pack.grouping.groupedBy(["Region"]) })).toBeInTheDocument();
    expect(screen.getAllByText(pack.grouping.rowCount(2)).length).toBeGreaterThan(0);
    expect(screen.getByText(pack.totals.grandTotal)).toBeInTheDocument();
  });
});

describe("DataTable's filter editors", () => {
  it("speak the language on screen: the multi-select's empty search", async () => {
    const pack = UI_KIT_LANGUAGE_PACKS.ms;
    const user = userEvent.setup();
    render(
      inLanguage(
        pack,
        <ServedDataTable
          rows={orders}
          columns={[{ accessorKey: "region", header: "Region" }]}
          getRowId={(order: Order): string => order.id}
          aria-label="Pesanan"
          features={[
            filtering({
              columns: {
                region: {
                  kind: "multi-select",
                  options: [
                    { value: "North", label: "Utara" },
                    { value: "South", label: "Selatan" },
                  ],
                },
              },
            }),
          ]}
        />,
      ),
    );
    await user.click(screen.getByRole("button", { name: "Region" }));
    await user.type(screen.getByRole("textbox", { name: "Region" }), "zzz");
    expect(screen.getByText(pack.dataGrid.filtering.noOptions)).toBeInTheDocument();
  });
});

describe("DataTable's cards", () => {
  it("offer the next batch and say how many show in the pack's words", () => {
    const words = UI_KIT_LANGUAGE_PACKS.ta.dataGrid.mobileCards;
    const many: readonly Order[] = Array.from({ length: 51 }, (_, index): Order => ({
      id: String(index),
      region: `R${String(index)}`,
      amount: index,
    }));
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS.ta,
        <ServedDataTable
          rows={many}
          columns={[{ accessorKey: "region", header: "Region" }]}
          getRowId={(order: Order): string => order.id}
          aria-label="Orders"
          features={[mobileCards()]}
        />,
      ),
    );
    expect(screen.getByRole("button", { name: words.showMore(1) })).toBeInTheDocument();
    expect(screen.getByText(words.shown(50, 51))).toBeInTheDocument();
    expect(words.showMore(1)).not.toBe(words.showMore(2));
  });
});

describe("DataTable's filter builder and chips", () => {
  it("speak the language on screen: the builder's button and dialog, and a chip", async () => {
    const words = UI_KIT_LANGUAGE_PACKS.ms.dataGrid;
    const user = userEvent.setup();
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS.ms,
        <ServedDataTable
          rows={orders}
          columns={[{ accessorKey: "region", header: "Region" }]}
          getRowId={(order: Order): string => order.id}
          aria-label="Pesanan"
          features={[filtering(), filterBuilder({ columns: { region: { kind: "text" } } }), filterChips()]}
          initialState={{ globalFilter: "Utara" }}
        />,
      ),
    );
    expect(screen.getByRole("group", { name: words.filterChips.region })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: words.filterChips.remove(words.filterChips.search("Utara")) })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: words.filterBuilder.trigger(0) }));
    expect(await screen.findByRole("dialog", { name: words.filterBuilder.title })).toBeInTheDocument();
    expect(screen.getByText(words.filterBuilder.empty)).toBeInTheDocument();
  });
});

describe("DataTable's saved views and saved filters", () => {
  it("speak the language on screen: each trigger, and the picker's heading and empty list", async () => {
    const words = UI_KIT_LANGUAGE_PACKS.ms.dataGrid;
    const store = createMemoryGridPreferencesStore();
    const user = userEvent.setup();
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS.ms,
        <ServedDataTable
          rows={orders}
          columns={[{ accessorKey: "region", header: "Region" }]}
          getRowId={(order: Order): string => order.id}
          aria-label="Pesanan"
          features={[savedViews({ gridId: "orders", store }), savedFilters({ gridId: "orders", store })]}
        />,
      ),
    );
    expect(await screen.findByRole("button", { name: words.savedFilters.trigger })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: words.savedViews.trigger }));
    expect(await screen.findByText(words.savedViews.empty)).toBeInTheDocument();
    expect(screen.getByText(words.savedViews.heading)).toBeInTheDocument();
  });
});

describe("DataTable's export menu", () => {
  it("speaks the language on screen: the menu, a format and the dialog's title", async () => {
    const words = UI_KIT_LANGUAGE_PACKS.ms.dataGrid.exporting;
    const user = userEvent.setup();
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS.ms,
        <ServedDataTable
          rows={orders}
          columns={[{ accessorKey: "region", header: "Region" }]}
          getRowId={(order: Order): string => order.id}
          aria-label="Pesanan"
          features={[exporting({ formats: ["csv", "xlsx"] })]}
        />,
      ),
    );
    await user.click(screen.getByRole("button", { name: words.menu }));
    await user.click(await screen.findByRole("menuitem", { name: words.format("csv") }));
    const dialog = await screen.findByRole("dialog", { name: words.title("csv") });
    expect(within(dialog).getByText(words.description)).toBeInTheDocument();
    expect(words.title("csv")).toBe("Eksport sebagai CSV");
  });
});

describe("DataTable's import dialog", () => {
  it("says why the server refused a bulk action in the pack's words, the column by its header", async () => {
    const user = userEvent.setup();
    const port = {
      execute: (command: GridBulkActionCommand): Promise<GridCommandResult> =>
        Promise.resolve({
          ...gridRejected(command.commandId, "The rows could not be found"),
          because: { code: "unreadable-match", field: "number" },
        }),
    };
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS.ms,
        <ServedDataTable
          rows={[{ id: "1", number: "INV-1" }]}
          columns={columns}
          getRowId={idOf}
          aria-label="Invois"
          features={[
            rowSelection({ rowLabel: (row) => row.getValue<string>("number") }),
            bulkActions({ port, actions: [{ id: "archive", label: "Arkib" }] }),
          ]}
        />,
      ),
    );
    await user.click(screen.getAllByRole("checkbox").at(0) ?? document.body);
    await user.click(screen.getByRole("button", { name: "Arkib" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      UI_KIT_LANGUAGE_PACKS.ms.dataGrid.bulkActions.rejected(
        "Arkib",
        "penapis Number tidak dapat dibaca di sini. Kosongkan penapis itu dan cuba lagi.",
      ),
    );
  });

  it("speaks the language on screen: its button, title and file field", async () => {
    const words = UI_KIT_LANGUAGE_PACKS.ms.dataGrid.importing;
    const user = userEvent.setup();
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS.ms,
        <ServedDataTable
          rows={orders}
          columns={[{ accessorKey: "region", header: "Region" }]}
          getRowId={(order: Order): string => order.id}
          aria-label="Pesanan"
          features={[
            importing({
              schema: z.object({ region: z.string() }),
              fields: [{ id: "region", label: "Wilayah", type: "text", required: true }],
              onImport: {
                supportsAtomic: true,
                commit: (): Promise<CommitOutcome> => Promise.resolve({ kind: "committed", rejected: [] }),
              },
            }),
          ]}
        />,
      ),
    );
    await user.click(screen.getByRole("button", { name: words.trigger }));
    const dialog = await screen.findByRole("dialog", { name: words.title });
    expect(within(dialog).getByLabelText(words.fileLabel)).toBeInTheDocument();
    expect(dialog.textContent).toMatch(/sehingga [\d,]+ baris\./u);
  });
});
