import { ProductLineRowSchema, SHOWCASE_CURRENCY, type ProductLineRow } from "@repo/contracts/showcase";
import { gridCellValue, type GridRecordModel } from "@repo/ui-kit-logic";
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
  type GridDocument,
  type SpreadsheetCellValidator,
  type SpreadsheetColumn,
  type SpreadsheetTransactionEvent,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import { Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { useShowcaseSheetRows } from "@/features/showcase/application/showcase-sheet-rows";

/** The API's product lines: the catalogue's top-level products, restocked 30 days after their last change. */
const PRODUCT_LINES_DATASET = "product-lines";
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

const Text = z.string().min(1).nullable().catch(null);
const Whole = z.number().nullable().catch(null);

/** The product line of `rowId` as the sheet holds it now. */
function lineOf(model: GridRecordModel, rowId: string): ProductLine {
  const read = (columnId: string): string | number | boolean | null => gridCellValue(model, rowId, columnId);
  return {
    id: rowId,
    sku: z.string().catch(rowId).parse(read("sku")),
    name: Text.parse(read("name")),
    category: Text.parse(read("category")),
    restockOn: Whole.parse(read("restockOn")),
    stock: Whole.parse(read("stock")),
    price: Whole.parse(read("price")),
    status: Text.parse(read("status")),
  };
}

/** The product lines a sheet's document holds, in its order: what the page keeps after every change. */
export function productLinesOf(document: GridDocument): ProductLine[] {
  return document.model.rowIds.map((rowId): ProductLine => lineOf(document.model, rowId));
}

/** A new, empty product, numbered after the ones added before it. */
export function newProductLine(serial: number): ProductLine {
  const id = `NEW-${String(serial).padStart(3, "0")}`;
  return { id, sku: id, name: null, category: null, restockOn: null, stock: 0, price: null, status: "Draft" };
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
 * The products are read once from the API, and the sheet is a draft over them: its edits, additions and deletions
 * stay on the page. A sort or filter on the server would start the sheet again from the rows it sends, losing the
 * draft, so this sheet offers neither. TODO(#51 sheet saves): save the draft through the Spreadsheet's `commandPort`
 * (a route from its cell transactions to row changes) and the buttons through the API's add and remove commands,
 * then read the rows with `source` so the sheet sorts and filters on the server.
 */
export function DataTableFree31Example(): React.JSX.Element {
  const products = useShowcaseSheetRows(PRODUCT_LINES_DATASET, ProductLineRowSchema, MOST_PRODUCTS);
  return <ProductSheet products={products} />;
}

/** The product sheet, its add and delete buttons, and the delete confirmation. */
function ProductSheet({ products }: { readonly products: readonly ProductLine[] }): React.JSX.Element {
  const [lines, setLines] = React.useState<readonly ProductLine[]>(products);
  const [selection, setSelection] = React.useState<GridCellSelection | null>(null);
  const [added, setAdded] = React.useState(0);
  const [doomed, setDoomed] = React.useState<string | null>(null);
  const target = activeProduct(lines, selection);

  const handleTransaction = React.useCallback((event: SpreadsheetTransactionEvent): void => {
    setLines(productLinesOf(event.document));
  }, []);

  const handleSelectionChange = React.useCallback((next: GridCellSelection | null): void => {
    setSelection(next);
  }, []);

  const handleAdd = (): void => {
    const serial = added + 1;
    setAdded(serial);
    setLines((current): readonly ProductLine[] => [...current, newProductLine(serial)]);
  };

  const handleDelete = (): void => {
    setLines((current): readonly ProductLine[] => current.filter((line): boolean => line.id !== doomed));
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
        <Spreadsheet<ProductLine>
          data={lines}
          columns={COLUMNS}
          getRowId={(line): string => line.id}
          features={FEATURES}
          onTransaction={handleTransaction}
          onSelectionChange={handleSelectionChange}
          sheetName="Products"
          locale="en-MY"
          height={420}
          aria-label="Products"
        />
      </CardContent>
      <AlertDialog
        open={doomed !== null}
        onOpenChange={(): void => {
          setDoomed(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this product?</AlertDialogTitle>
            <AlertDialogDescription>
              {`${productTitle(lines.find((line): boolean => line.id === doomed))} and its cells are removed from the sheet. Adding or deleting a line starts a new undo history.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleDelete}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
