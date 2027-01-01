// Extra scenario E3, Product catalogue (PRESETS.md): products with their variants as sub-rows that open and close, the
// name and SKU pinned at the start, and each row's price and stock edited in a side sheet. The form checks what it is
// given (a price in ringgit to the sen, never below the product's own price for a variant, a whole stock of zero or
// more) and saves typed edits through a pure handler; a product's stock is always the sum of its variants'.

import { CurrencyFormatSpecSchema, formatCurrencyValue, formatResultText } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  columnPinning,
  DataTable,
  expanding,
  sideSheet,
  sorting,
  type DataTableColumnDef,
  type GridRowLabel,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import { Field, FieldDescription, FieldError } from "@repo/ui/components/field";
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
  NumberFieldScrubArea,
} from "@repo/ui/components/number-field";
import * as React from "react";

import {
  productCatalogueDataset,
  SAMPLE_CURRENCY,
  SAMPLE_LOCALE,
  type CatalogueRow,
} from "@/features/showcase/sample-data/data-grid";

import { ExtraScenario, indexRows } from "./data-table-extra-shared";

/** A catalogue row with its variants: a product's are its sub-rows, a variant's are none. */
export interface CatalogueEntry extends CatalogueRow {
  readonly variants: readonly CatalogueEntry[];
}

/**
 * The rows as a tree: each product followed by its variants, as the flat list gives them. A variant whose product is
 * not in the list stays at the top level, so no row is lost. The tree is one level deep, so nothing recurses.
 */
export function catalogueTreeOf(rows: readonly CatalogueRow[]): readonly CatalogueEntry[] {
  const byProduct = new Map<string, CatalogueEntry[]>();
  const productIds = new Set(rows.filter((row) => row.parentId === null).map((row) => row.id));
  for (const row of rows) {
    if (row.parentId !== null && productIds.has(row.parentId)) {
      const siblings = byProduct.get(row.parentId) ?? [];
      siblings.push({ ...row, variants: [] });
      byProduct.set(row.parentId, siblings);
    }
  }
  return rows
    .filter((row) => row.parentId === null || !productIds.has(row.parentId))
    .map((row): CatalogueEntry => ({ ...row, variants: byProduct.get(row.id) ?? [] }));
}

/** A typed change to the catalogue. Prices are whole sen. */
export type CatalogueEdit =
  | { readonly type: "catalogue.set-price"; readonly id: string; readonly price: number; readonly at: number }
  | { readonly type: "catalogue.set-stock"; readonly id: string; readonly stock: number; readonly at: number };

/** A product's stock as the sum of its variants', for every product that has variants. */
function withProductStock(rows: readonly CatalogueRow[]): readonly CatalogueRow[] {
  const sums = new Map<string, number>();
  for (const row of rows) {
    if (row.parentId !== null) sums.set(row.parentId, (sums.get(row.parentId) ?? 0) + row.stock);
  }
  return rows.map((row): CatalogueRow => {
    const sum = sums.get(row.id);
    return sum === undefined || sum === row.stock ? row : { ...row, stock: sum };
  });
}

/** Applies one edit to the rows: the edited row changes and is marked updated, and every product's stock follows. */
export function applyCatalogueEdit(rows: readonly CatalogueRow[], edit: CatalogueEdit): readonly CatalogueRow[] {
  const edited = rows.map((row): CatalogueRow => {
    if (row.id !== edit.id) return row;
    return edit.type === "catalogue.set-price"
      ? { ...row, price: edit.price, updatedAt: edit.at }
      : { ...row, stock: edit.stock, updatedAt: edit.at };
  });
  return withProductStock(edited);
}

/** What the form holds: the price in ringgit and the stock, each `null` when the field is empty. */
export interface CatalogueDraft {
  readonly price: number | null;
  readonly stock: number | null;
}

/** Why a draft cannot be saved, by field. */
export interface CatalogueDraftErrors {
  readonly price?: string;
  readonly stock?: string;
}

/** A draft checked: the edits to save, or why not. */
export type CatalogueDraftResult =
  | { readonly ok: true; readonly edits: readonly CatalogueEdit[] }
  | { readonly ok: false; readonly errors: CatalogueDraftErrors };

const MONEY_SPEC = CurrencyFormatSpecSchema.parse({});

/** An amount in sen as the table writes it, such as "RM 12.50". */
export function ringgitText(sen: number): string {
  return formatResultText(formatCurrencyValue(sen, SAMPLE_CURRENCY, MONEY_SPEC, SAMPLE_LOCALE), String(sen));
}

/** Whether a row's stock is its own, not the sum of its variants'. */
export function ownsStock(row: CatalogueRow, rows: readonly CatalogueRow[]): boolean {
  return !rows.some((other) => other.parentId === row.id);
}

/** Why `price` (ringgit) cannot be the price of `row`, or the price in whole sen. */
function checkPrice(row: CatalogueRow, rows: readonly CatalogueRow[], price: number | null): string | number {
  if (price === null) return "Enter a price.";
  if (price < 0) return "A price cannot be below RM 0.00.";
  const sen = Math.round(price * 100);
  if (Math.abs(price * 100 - sen) > 1e-6) return "Use at most 2 decimal places: a price is a whole number of sen.";
  const product = rows.find((other) => other.id === row.parentId);
  if (product !== undefined && sen < product.price) {
    return `A variant costs at least its product: ${ringgitText(product.price)} or more.`;
  }
  const cheapest = Math.min(...rows.filter((other) => other.parentId === row.id).map((variant) => variant.price));
  if (sen > cheapest) return `A product costs no more than its cheapest variant: ${ringgitText(cheapest)} or less.`;
  return sen;
}

/** Why `stock` cannot be a row's stock, or `null` when it can. */
function checkStock(stock: number | null): string | null {
  if (stock === null) return "Enter the stock.";
  if (!Number.isInteger(stock)) return "Stock is a whole number of units.";
  if (stock < 0) return "Stock cannot be below 0.";
  return null;
}

/**
 * Checks the draft for the row `id` and, when it is sound, turns it into edits stamped `at`. A product with variants
 * has no stock of its own, so its draft's stock is not read. A field left as it was makes no edit.
 */
export function catalogueEditsOf(
  rows: readonly CatalogueRow[],
  id: string,
  draft: CatalogueDraft,
  at: number,
): CatalogueDraftResult {
  const row = rows.find((each) => each.id === id);
  if (row === undefined) return { ok: false, errors: { price: "This row is no longer in the catalogue." } };
  const price = checkPrice(row, rows, draft.price);
  const stockProblem = ownsStock(row, rows) ? checkStock(draft.stock) : null;
  if (Number.isFinite(price) && stockProblem === null) {
    const edits: CatalogueEdit[] = [];
    const sen = Number(price);
    if (sen !== row.price) edits.push({ type: "catalogue.set-price", id, price: sen, at });
    const stock = draft.stock ?? row.stock;
    if (ownsStock(row, rows) && stock !== row.stock) edits.push({ type: "catalogue.set-stock", id, stock, at });
    return { ok: true, edits };
  }
  return {
    ok: false,
    errors: {
      ...(Number.isFinite(price) ? {} : { price: String(price) }),
      ...(stockProblem === null ? {} : { stock: stockProblem }),
    },
  };
}

/** What the side sheet's form reads and writes: the rows now, and how to save edits. */
interface CatalogueEditing {
  readonly rows: readonly CatalogueRow[];
  readonly save: (edits: readonly CatalogueEdit[]) => void;
}

/** The catalogue a form edits; `null` outside a catalogue table. */
const CatalogueEditingContext = React.createContext<CatalogueEditing | null>(null);

/** The props of the side sheet's form. */
export interface CatalogueSheetFormProps {
  readonly rowId: string;
  readonly close: () => void;
}

/** The price and stock of one row, checked before they are saved. */
export function CatalogueSheetForm({ rowId, close }: CatalogueSheetFormProps): React.JSX.Element {
  const editing = React.useContext(CatalogueEditingContext);
  const row = React.useMemo(
    () => (editing === null ? undefined : indexRows(editing.rows, (each): string => each.id).get(rowId)),
    [editing, rowId],
  );
  const [price, setPrice] = React.useState<number | null>(row === undefined ? null : row.price / 100);
  const [stock, setStock] = React.useState<number | null>(row?.stock ?? null);
  const [errors, setErrors] = React.useState<CatalogueDraftErrors>({});
  const priceErrorId = React.useId();
  const stockErrorId = React.useId();
  if (editing === null || row === undefined) {
    return <p className="px-4 text-sm text-muted-foreground">This row is no longer in the catalogue.</p>;
  }
  const { rows, save } = editing;
  const variants = rows.filter((other) => other.parentId === row.id);
  const product = rows.find((other) => other.id === row.parentId);

  /** Checks the draft and saves it, or shows why not. */
  const submit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const result = catalogueEditsOf(rows, row.id, { price, stock }, Date.now());
    if (result.ok) {
      save(result.edits);
      close();
    } else {
      setErrors(result.errors);
    }
  };

  return (
    <form className="flex flex-col gap-4 px-4" noValidate onSubmit={submit}>
      <p className="text-sm text-muted-foreground">
        {row.sku} · {row.category}
      </p>
      <Field>
        <NumberField
          value={price}
          onValueChange={setPrice}
          min={0}
          step={0.01}
          format={{ minimumFractionDigits: 2, maximumFractionDigits: 4 }}
          aria-invalid={errors.price === undefined ? undefined : true}
        >
          <NumberFieldScrubArea label="Price (RM)" />
          <NumberFieldGroup>
            <NumberFieldInput aria-describedby={errors.price === undefined ? undefined : priceErrorId} />
            <NumberFieldDecrement />
            <NumberFieldIncrement />
          </NumberFieldGroup>
        </NumberField>
        <FieldDescription>
          {product === undefined
            ? variants.length === 0
              ? "In ringgit, to the sen."
              : "In ringgit, to the sen; no more than its cheapest variant."
            : `In ringgit, to the sen; at least the product's ${ringgitText(product.price)}.`}
        </FieldDescription>
        {errors.price === undefined ? null : <FieldError id={priceErrorId}>{errors.price}</FieldError>}
      </Field>
      {variants.length === 0 ? (
        <Field>
          <NumberField
            value={stock}
            onValueChange={setStock}
            min={0}
            step={1}
            aria-invalid={errors.stock === undefined ? undefined : true}
          >
            <NumberFieldScrubArea label="Stock (units)" />
            <NumberFieldGroup>
              <NumberFieldInput aria-describedby={errors.stock === undefined ? undefined : stockErrorId} />
              <NumberFieldDecrement />
              <NumberFieldIncrement />
            </NumberFieldGroup>
          </NumberField>
          {errors.stock === undefined ? null : <FieldError id={stockErrorId}>{errors.stock}</FieldError>}
        </Field>
      ) : (
        <p className="text-sm">
          Stock: {row.stock.toLocaleString(SAMPLE_LOCALE)} units, the sum of its {variants.length} variants. Change a
          variant&apos;s stock to change it.
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit">Save</Button>
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** The words and tones of a status. */
const STATUSES: readonly {
  readonly value: CatalogueRow["status"];
  readonly label: string;
  readonly tone: "success" | "neutral" | "muted";
}[] = [
  { value: "active", label: "Active", tone: "success" },
  { value: "draft", label: "Draft", tone: "neutral" },
  { value: "archived", label: "Archived", tone: "muted" },
];

const COLUMNS: readonly DataTableColumnDef<CatalogueEntry>[] = [
  {
    accessorKey: "name",
    header: "Product",
    size: 300,
    cell: analyticsCell(
      cellRenderer<CatalogueEntry, "avatar">("avatar", {
        shape: "square",
        showName: true,
        descriptionFor: (entry): string =>
          entry.parentId === null
            ? `${String(entry.variants.length)} ${entry.variants.length === 1 ? "variant" : "variants"}`
            : "Variant",
      }),
    ),
  },
  { accessorKey: "sku", header: "SKU", cell: analyticsCell(cellRenderer<CatalogueEntry, "text">("text", { copyable: true })) },
  {
    accessorKey: "category",
    header: "Category",
    cell: analyticsCell(cellRenderer<CatalogueEntry, "badge">("badge", { variant: "outline" })),
  },
  { accessorKey: "colour", header: "Colour" },
  { accessorKey: "size", header: "Size" },
  {
    accessorKey: "price",
    header: "Price",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<CatalogueEntry, "currency">("currency", { currency: SAMPLE_CURRENCY })),
  },
  {
    accessorKey: "stock",
    header: "Stock",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<CatalogueEntry, "number">("number", {})),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: analyticsCell(cellRenderer<CatalogueEntry, "status">("status", { options: STATUSES })),
  },
  {
    accessorKey: "updatedAt",
    header: "Updated",
    cell: analyticsCell(cellRenderer<CatalogueEntry, "date">("date", { mode: "relative" })),
  },
];

/** A row's name and SKU, so two products with one name are told apart. */
const rowLabel: GridRowLabel = (row) => `${String(row.getValue("name"))}, ${String(row.getValue("sku"))}`;

const FEATURES = [
  sorting(),
  expanding({ rowLabel }),
  columnPinning(),
  sideSheet({
    rowLabel,
    render: (row, close): React.ReactNode => <CatalogueSheetForm key={row.id} rowId={row.id} close={close} />,
  }),
  // TODO(#51 wiring): importing({ formats: ["csv", "xlsx"] }) — bring in a supplier's price and stock sheet, checked
  // row by row with the same rules as the form (catalogueEditsOf) before anything is applied.
];

/** A product's variants, as its sub-rows. */
function variantsOf(entry: CatalogueEntry): readonly CatalogueEntry[] | undefined {
  return entry.variants.length === 0 ? undefined : entry.variants;
}

const CATALOGUE: readonly CatalogueRow[] = productCatalogueDataset.rows().toArray();

/** The props of the catalogue's table. */
export interface ProductCatalogueTableProps {
  /** The rows to start from: products, each followed by its variants. */
  readonly initialRows: readonly CatalogueRow[];
}

/** The catalogue over `initialRows`: variants as sub-rows, price and stock edited in a side sheet. */
export function ProductCatalogueTable({ initialRows }: ProductCatalogueTableProps): React.JSX.Element {
  const [rows, setRows] = React.useState<readonly CatalogueRow[]>(initialRows);
  const save = React.useCallback((edits: readonly CatalogueEdit[]): void => {
    setRows((current) => edits.reduce(applyCatalogueEdit, current));
  }, []);
  const editing = React.useMemo((): CatalogueEditing => ({ rows, save }), [rows, save]);
  const tree = React.useMemo(() => catalogueTreeOf(rows), [rows]);
  return (
    <ExtraScenario
      actions={
        <p className="text-sm text-muted-foreground">
          Open a row to change its price or stock. A product&apos;s stock is the sum of its variants&apos;.
        </p>
      }
    >
      <CatalogueEditingContext.Provider value={editing}>
        <DataTable
          data={tree}
          columns={COLUMNS}
          getRowId={(entry): string => entry.id}
          getSubRows={variantsOf}
          aria-label="Product catalogue"
          features={FEATURES}
          maxHeight={560}
          initialState={{ columnPinning: { start: ["name", "sku"], end: [] } }}
        />
      </CatalogueEditingContext.Provider>
    </ExtraScenario>
  );
}

/** Extra scenario E3: the sample catalogue's products with their variants. */
export function DataTableExtraE03Example(): React.JSX.Element {
  return <ProductCatalogueTable initialRows={CATALOGUE} />;
}
