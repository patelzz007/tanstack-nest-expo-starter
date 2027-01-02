import { MobileProductRowSchema } from "@repo/contracts/showcase/mobile";
import { gridTransactionCommand } from "@repo/ui-kit-logic";
import { Badge } from "@repo/ui-native/components/badge";
import { DataGrid, DataGridContainer, DataGridTable } from "@repo/ui-native/components/data-grid";
import {
  dataGridValueText,
  type DataGridCellsChangeDetails,
  type DataGridCopyDetails,
  type DataGridFeatures,
  type DataGridTableLayout,
} from "@repo/ui-native/lib/data-grid";
import type { ColumnDef } from "@tanstack/react-table";
import * as Clipboard from "expo-clipboard";
import * as React from "react";
import { Text, View } from "react-native";

import { useShowcaseTable } from "../showcase-table-source";
import { useServerGrid } from "./data-grid-sample";
import {
  formatUsd,
  parseCount,
  PRODUCTS_DATASET,
  productStatus,
  type Product,
  type ProductStatus,
} from "./data-grid-sample-records";

const WIDTH = { sku: 96, name: 180, stock: 90, price: 110, status: 120 } satisfies Record<string, number>;
const STATUS_TONES: Readonly<Record<ProductStatus, "success" | "warning" | "destructive">> = {
  "In stock": "success",
  "Low stock": "warning",
  "Sold out": "destructive",
};

/** One cell the API is sent: a product's field and its new value. */
export interface ProductCellWrite {
  readonly rowId: string;
  readonly columnId: string;
  readonly value: string | number;
}

/** The cells a change writes, as the API's fields: the name as text, the stock and the price as numbers. */
export function productCellWrites(details: DataGridCellsChangeDetails<Product>): ProductCellWrite[] {
  return details.changes.map((change): ProductCellWrite => {
    const text = dataGridValueText(change.value);
    return {
      rowId: change.rowId,
      columnId: change.columnId,
      value: change.columnId === "name" ? text : (parseCount(text) ?? 0),
    };
  });
}

/** How many changes this example has sent, for each one's command id. */
let sent = 0;

/** A product's id. */
function productId(product: Product): string {
  return product.id;
}

/** A product's status badge, from its stock as the server holds it. */
function StatusBadge({ stock }: { readonly stock: number }): React.JSX.Element {
  const status = productStatus(stock);
  return <Badge label={status} tone={STATUS_TONES[status]} variant="light" size="sm" />;
}

/** All seven products on one page. */
const PAGE_SIZE = 50;

/** A typed product name, trimmed; a blank one is not taken. */
export function parseName(raw: string): string | undefined {
  const name = raw.trim();
  return name === "" ? undefined : name;
}

const COLUMNS: ColumnDef<DataGridFeatures, Product>[] = [
  { accessorKey: "sku", header: "SKU", size: WIDTH.sku, meta: { cellEdit: { editable: false } } },
  {
    accessorKey: "name",
    header: "Product",
    size: WIDTH.name,
    meta: { cellEdit: { parse: parseName } },
  },
  {
    accessorKey: "stock",
    header: "Stock",
    size: WIDTH.stock,
    meta: { align: "end", cellEdit: { parse: parseCount, clearValue: 0, control: "number" } },
  },
  {
    accessorKey: "price",
    header: "Price",
    cell: ({ row }) => <Text className="text-label font-sans text-foreground tabular-nums">{formatUsd(row.original.price)}</Text>,
    size: WIDTH.price,
    meta: { align: "end", cellEdit: { parse: parseCount, clearValue: 0, control: "number" } },
  },
  {
    id: "status",
    header: "Status",
    // Read from the stock, so it moves with an edit the moment the server has it.
    accessorFn: (product: Product): string => productStatus(product.stock),
    cell: ({ row }) => <StatusBadge stock={row.original.stock} />,
    size: WIDTH.status,
    enableSorting: false,
    meta: { cellEdit: { editable: false } },
  },
];

const LAYOUT: DataGridTableLayout = { cellSelection: true, cellBorder: true, dense: true };

function readClipboard(): Promise<string> {
  return Clipboard.getStringAsync();
}

// A product sheet from the API: tap a cell, long-press another to select the block, then copy, paste, fill, clear or
// edit it. Each change is one transaction to the API, and the sheet reads the rows again when it lands.
export function DataGrid31Example(): React.JSX.Element {
  const { source, commands } = useShowcaseTable(PRODUCTS_DATASET, MobileProductRowSchema);
  const grid = useServerGrid({ source, columns: COLUMNS, getRowId: productId, pageSize: PAGE_SIZE });
  const [log, setLog] = React.useState("Tap a cell to start.");
  const change = React.useCallback(
    (details: DataGridCellsChangeDetails<Product>): void => {
      const cells = productCellWrites(details);
      const refused = details.rejected.length === 0 ? "" : `, ${String(details.rejected.length)} refused`;
      if (cells.length === 0) {
        setLog(`${details.source}: nothing written${refused}`);
        return;
      }
      sent += 1;
      const command = gridTransactionCommand({
        id: `product-sheet-${String(sent)}`,
        origin: details.source,
        commands: [{ type: "set-cells", cells }],
      });
      commands.execute(command, {}).then(
        (result): void => {
          setLog(
            result.kind === "applied"
              ? `${details.source}: ${String(cells.length)} written${refused}`
              : `${details.source}: the server refused it`,
          );
        },
        (): void => {
          setLog(`${details.source}: not sent; try again`);
        },
      );
    },
    [commands],
  );
  const copy = React.useCallback((details: DataGridCopyDetails): void => {
    Clipboard.setStringAsync(details.text)
      .then((): void => {
        setLog(`Copied ${String(details.rowCount * details.columnCount)} cells`);
      })
      // A refused copy changes nothing on screen; the log keeps its last line.
      .catch((): void => undefined);
  }, []);
  return (
    <DataGrid
      table={grid.table}
      recordCount={grid.recordCount}
      isLoading={grid.isLoading}
      tableLayout={LAYOUT}
      onCellsChange={change}
      onCellsCopy={copy}
      readClipboard={readClipboard}
    >
      <View className="w-full gap-2">
        <DataGridContainer>
          <DataGridTable />
        </DataGridContainer>
        <Text accessibilityLiveRegion="polite" className="text-caption font-sans text-muted-foreground">
          {log}
        </Text>
      </View>
    </DataGrid>
  );
}
