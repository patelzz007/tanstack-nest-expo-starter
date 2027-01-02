import { ProductLineRowSchema, SHOWCASE_CURRENCY, type ProductLineRow } from "@repo/contracts/showcase";
import type { GridCommandResult } from "@repo/ui-kit-logic";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import {
  clipboard,
  editing,
  fillHandle,
  history,
  rangeSelection,
  Spreadsheet,
  validation,
  type GridCellSelection,
  type SpreadsheetCellValidator,
  type SpreadsheetColumn,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import { Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import {
  type ShowcaseRowWrite,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { useShowcaseSheetRows } from "@/features/showcase/application/showcase-sheet-rows";
import { useShowcaseSheetCommands } from "@/features/showcase/application/showcase-sheet-writes";

/** The API's product lines: the catalogue's top-level products, restocked 30 days after their last change. */
export const PRODUCT_LINES_DATASET = "product-lines";
/** The most products the sheet reads: every line the dataset holds. */
const MOST_PRODUCTS = 100;

/** The statuses a product may have, as typed into its cell. */
export const PRODUCT_STATUSES: readonly string[] = ["Active", "Draft", "Archived"];

/** One product line of the sheet. Price is in ringgit (the sheet's money is in major units); restock is an epoch day. */
export type ProductLine = ProductLineRow;

const COLUMNS: readonly SpreadsheetColumn<ProductLine>[] = [
  { id: "sku", header: "SKU", accessor: (line): string => line.sku, type: "text", readOnly: true, pin: "start", width: 130 },
  { id: "name", header: "Product", accessor: (line): string | null => line.name, type: "text", width: 200 },
  { id: "category", header: "Category", accessor: (line): string | null => line.category, type: "text", width: 140 },
  { id: "restockOn", header: "Restock", accessor: (line): number | null => line.restockOn, type: "date", width: 130 },
  { id: "stock", header: "Stock", accessor: (line): number | null => line.stock, type: "number", width: 90 },
  {
    id: "price",
    header: "Price",
    accessor: (line): number | null => line.price,
    type: "number",
    format: { type: "currency", currency: SHOWCASE_CURRENCY },
    width: 120,
  },
  { id: "status", header: "Status", accessor: (line): string | null => line.status, type: "text", width: 110 },
];

/**
 * The rules the column types cannot know: stock is a whole number of at least 0, a price is not negative, and a
 * status is one of the three. An empty cell is allowed everywhere.
 */
export function validateProductCell(input: SpreadsheetValidationInput): SpreadsheetValidationResult {
  if (input.value === null) {
    return { ok: true };
  }
  if (input.columnId === "stock" && !z.int().min(0).safeParse(input.value).success) {
    return { ok: false, message: "Stock is a whole number of at least 0" };
  }
  if (input.columnId === "price" && !z.number().min(0).safeParse(input.value).success) {
    return { ok: false, message: "A price can't be negative" };
  }
  if (input.columnId === "status" && !PRODUCT_STATUSES.includes(String(input.value))) {
    return { ok: false, message: `Status is ${PRODUCT_STATUSES.join(", ")}` };
  }
  return { ok: true };
}

const VALIDATOR: SpreadsheetCellValidator = { validate: validateProductCell };
/** One sheet, no formulas: a product list is data, not a model. */
const FEATURES = [rangeSelection(), clipboard(), editing(), history(), fillHandle(), validation({ validator: VALIDATOR })];

/** What the sheet's buttons ask the API: a new draft line, numbered after the ones added before it, or a removal. */
export type ProductCommand =
  | { readonly type: "add-product"; readonly commandId: string; readonly serial: number }
  | { readonly type: "delete-product"; readonly commandId: string; readonly rowId: string };

/** A new, empty product's values, numbered after the ones added before it: the API gives it its id. */
export function newProductValues(serial: number): Omit<ProductLine, "id"> {
  const sku = `NEW-${String(serial).padStart(3, "0")}`;
  return { sku, name: null, category: null, restockOn: null, stock: 0, price: null, status: "Draft" };
}

/** The API's write of a button's command: the draft line added last, or the line removed whatever its version. */
export function productWrites(command: ProductCommand): readonly ShowcaseRowWrite[] {
  return command.type === "add-product"
    ? [{ kind: "add", datasetId: PRODUCT_LINES_DATASET, values: newProductValues(command.serial), draftId: command.commandId }]
    : [{ kind: "remove", datasetId: PRODUCT_LINES_DATASET, rowId: command.rowId, version: null }];
}

/** What the page says of a button's command that did not land, or `null` when it did. */
export function productRefusal(action: string, result: GridCommandResult): string | null {
  if (result.kind === "applied") return null;
  return result.kind === "rejected"
    ? `${action} was refused: ${result.reason}`
    : `${action} was refused: the line changed. Try again.`;
}

/** The product of the active cell, or `null` when no cell is selected. */
function activeProduct(lines: readonly ProductLine[], selection: GridCellSelection | null): ProductLine | null {
  return lines.find((line): boolean => line.id === selection?.active.rowId) ?? null;
}

/** What the delete confirmation calls a product: its name, else its SKU. */
export function productTitle(line: ProductLine | undefined): string {
  return line?.name ?? line?.sku ?? "This product";
}

/**
 * Free example 31: a product sheet to edit like a spreadsheet. Click a cell, drag or Shift-click a range, type or
 * press F2 to edit, copy, cut and paste with Ctrl or Cmd and C, X and V, fill down with the handle, and undo with Ctrl or
 * Cmd and Z. Stock, price and status are checked as they are typed. "Add product" appends a draft line, and "Delete
 * product" removes the line of the active cell once confirmed.
 *
 * Every edit, paste and fill is saved to the API as a change of its row, which checks stock, price and status too
 * and refuses what breaks them (the cell rolls back and says why). The buttons ask the API to add or remove a line,
 * and the sheet reads its lines again; the API sorts and filters them.
 */
export function DataTableFree31Example(): React.JSX.Element {
  // The API's lines, read again after every change: the count, and the name the delete confirmation gives.
  const lines = useShowcaseSheetRows(PRODUCT_LINES_DATASET, ProductLineRowSchema, MOST_PRODUCTS);
  const source = useShowcaseDatasetSource(PRODUCT_LINES_DATASET, ProductLineRowSchema);
  const commandPort = useShowcaseSheetCommands(PRODUCT_LINES_DATASET);
  const buttons = useShowcaseRowCommands<ProductCommand>(productWrites);
  const [selection, setSelection] = React.useState<GridCellSelection | null>(null);
  const [added, setAdded] = React.useState(0);
  const [doomed, setDoomed] = React.useState<string | null>(null);
  const [refusal, setRefusal] = React.useState<string | null>(null);
  const target = activeProduct(lines, selection);

  const handleSelectionChange = React.useCallback((next: GridCellSelection | null): void => {
    setSelection(next);
  }, []);

  const handleAdd = (): void => {
    const serial = added + 1;
    setAdded(serial);
    void buttons.execute({ type: "add-product", commandId: `add-${String(serial)}`, serial }, {}).then((result): void => {
      setRefusal(productRefusal("Add product", result));
    });
  };

  const handleDelete = (rowId: string): void => {
    void buttons.execute({ type: "delete-product", commandId: `delete-${rowId}`, rowId }, {}).then((result): void => {
      setRefusal(productRefusal("Delete product", result));
    });
    setSelection(null);
    setDoomed(null);
  };

  const deleteLabel = (
    <>
      <Trash2 aria-hidden="true" />
      Delete product
    </>
  );

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Products</CardTitle>
        <CardDescription>
          {`${String(lines.length)} products. Select cells to edit, copy, cut or paste them; stock, price and status are checked as you type.`}
        </CardDescription>
        <CardAction className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleAdd}>
            <Plus aria-hidden="true" />
            Add product
          </Button>
          {target === null ? (
            <Button variant="outline" size="sm" disabled>
              {deleteLabel}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={(): void => {
                setDoomed(target.id);
              }}
            >
              {deleteLabel}
            </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardContent>
        {refusal === null ? null : (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {refusal}
          </p>
        )}
        <Spreadsheet<ProductLine>
          source={source}
          commandPort={commandPort}
          columns={COLUMNS}
          getRowId={(line): string => line.id}
          features={FEATURES}
          onSelectionChange={handleSelectionChange}
          sheetName="Products"
          locale="en-MY"
          height={420}
          aria-label="Products"
        />
      </CardContent>
      {doomed === null ? null : (
        <AlertDialog
          open
          onOpenChange={(): void => {
            setDoomed(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this product?</AlertDialogTitle>
              <AlertDialogDescription>
                {`${productTitle(lines.find((line): boolean => line.id === doomed))} is removed from the catalogue on the API.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={(): void => {
                  handleDelete(doomed);
                }}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </Card>
  );
}
