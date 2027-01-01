// The DataTable in the language on screen (#51, plan 12.4): under a `UiKitLabelsProvider` the grid's core copy and
// each feature's words come from the pack; the consumer's own `labels` still win; without a provider, English.

import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import type { UiKitLabels } from "@repo/ui/lib/labels/ui-kit-labels";
import { render, screen } from "@testing-library/react";
import type * as React from "react";
import { describe, expect, it } from "vite-plus/test";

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
    render(inLanguage(UI_KIT_LANGUAGE_PACKS.ms, <DataTable data={[]} columns={columns} getRowId={idOf} aria-label="Invois" />));
    expect(screen.getByRole("cell", { name: UI_KIT_LANGUAGE_PACKS.ms.dataGrid.grid.empty })).toBeInTheDocument();
  });

  it("keeps the consumer's own words over the pack's", () => {
    render(
      inLanguage(
        UI_KIT_LANGUAGE_PACKS["zh-Hans"],
        <DataTable data={[]} columns={columns} getRowId={idOf} aria-label="发票" labels={{ empty: "还没有发票" }} />,
      ),
    );
    expect(screen.getByRole("cell", { name: "还没有发票" })).toBeInTheDocument();
  });

  it("is English without a provider", () => {
    render(<DataTable data={[]} columns={columns} getRowId={idOf} aria-label="Invoices" />);
    expect(screen.getByRole("cell", { name: "No rows" })).toBeInTheDocument();
  });
});
