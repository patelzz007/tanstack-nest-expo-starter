// Extra scenario E3, Product catalogue (PRESETS.md): products with their variants as sub-rows that open and close, the
// name and SKU pinned at the start, and each row's price and stock edited in a side sheet. The form checks what it is
// given (a price in ringgit to the sen, never below the product's own price for a variant, a whole stock of zero or
// more) and saves typed edits; a product's stock is always the sum of its variants'. "Import" brings in a supplier's
// price and stock sheet (CSV or Excel: a SKU with its price in ringgit, its stock, or both); each line is checked with
// the form's own rules, in order, and a line that breaks one is listed with its reason. The API
// (`/showcase-datasets/product-catalogue`, #51) sorts and pages the products, gives each page's variants, finds the rows a
// supplier's sheet names, and keeps each price and stock it is sent.

import type { GridFilterGroup, GridPage, GridQuery } from "@repo/contracts";
import { type CatalogueRow, CatalogueRowSchema } from "@repo/contracts/showcase";
import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatResultText,
  type CommitBatch,
  type CommitOutcome,
  type GridCallOptions,
  type GridCommandPort,
  type GridLoadError,
  type GridResult,
  type ImportCommitter,
  type ImportField,
  type ImportRecordParser,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  analyticsCell,
  columnPinning,
  DataTable,
  expanding,
  importing,
  sideSheet,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridQueryPort,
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
import { z } from "zod";

import { type ShowcaseRowChangeInput, useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import {
  EXTRA_CURRENCY,
  EXTRA_LOCALE,
  ExtraScenario,
  oneOfFilter,
  servedRowsWhere,
  useRowChanges,
  type RowChangesCommand,
  type ServedRows,
} from "./data-table-extra-shared";

/** The dataset the catalogue reads: 90 products and variants. */
export const CATALOGUE_DATASET = "product-catalogue";

/** A catalogue row as the table shows it: a product with its variants as sub-rows, or a variant with its product. */
export interface CatalogueEntry extends CatalogueRow {
  readonly variants: readonly CatalogueEntry[];
  /** A variant's product; `null` for a product. */
  readonly product: CatalogueRow | null;
  /** A variant's product's variants, itself among them; none for a product. */
  readonly siblings: readonly CatalogueRow[];
}

/** The products of a page with their variants under them; a variant whose product is not on the page is left out. */
export function catalogueTreeOf(products: readonly CatalogueRow[], variants: readonly CatalogueRow[]): readonly CatalogueEntry[] {
  return products.map((product): CatalogueEntry => {
    const own = variants.filter((variant) => variant.parentId === product.id);
    return {
      ...product,
      product: null,
      siblings: [],
      variants: own.map((variant): CatalogueEntry => ({ ...variant, product, variants: [], siblings: own })),
    };
  });
}

/** The query for the products of `query`'s page: the same sorting and page, over products only (depth 0). */
export function productsQuery(query: GridQuery): GridQuery {
  const products: GridFilterGroup = {
    kind: "group",
    combinator: "and",
    children: [{ kind: "condition", field: "depth", operator: "eq", value: 0 }],
  };
  const filter: GridFilterGroup =
    query.filter === null ? products : { ...products, children: [...products.children, query.filter] };
  return { ...query, filter };
}

/** The query for the variants of `products`, every one in one read, in the table's order. */
export function variantsQuery(query: GridQuery, products: readonly CatalogueRow[]): GridQuery {
  return {
    sorting: query.sorting,
    filter: oneOfFilter(
      "parentId",
      products.map((product) => product.id),
    ),
    search: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize: 1000 },
    grouping: [],
  };
}

/** A page of products with the variants read for them. */
function treePage(products: GridPage<CatalogueRow>, variants: readonly CatalogueRow[]): GridPage<CatalogueEntry> {
  return { ...products, rows: catalogueTreeOf(products.rows, variants) };
}

/**
 * The catalogue as a tree, read from `rows`: a page of products (the API sorts and pages them), then the variants of
 * those products in one more read. `peek` gives the tree when the cache holds both reads, so a server render shows it;
 * `preload` starts both reads, the variants once the products are known. With `peeks` false it has neither, so the
 * table loads every page it shows: how it reads the rows again once the API has a change, since the cache keeps the
 * pages from before until they are read.
 */
export function catalogueTreeSource(rows: GridQueryPort<CatalogueRow>, peeks: boolean = true): GridQueryPort<CatalogueEntry> {
  const trees = new WeakMap<GridPage<CatalogueRow>, WeakMap<GridPage<CatalogueRow>, GridPage<CatalogueEntry>>>();
  /** The tree of two pages, the same object while both pages are the same. */
  const treeOf = (products: GridPage<CatalogueRow>, variants: GridPage<CatalogueRow>): GridPage<CatalogueEntry> => {
    const byVariants = trees.get(products) ?? new WeakMap<GridPage<CatalogueRow>, GridPage<CatalogueEntry>>();
    trees.set(products, byVariants);
    const held = byVariants.get(variants);
    if (held !== undefined) return held;
    const tree = treePage(products, variants.rows);
    byVariants.set(variants, tree);
    return tree;
  };
  const { peek, preload } = peeks ? rows : { peek: undefined, preload: undefined };
  return {
    capabilities: rows.capabilities,
    load: async (query: GridQuery, call: GridCallOptions): Promise<GridResult<GridPage<CatalogueEntry>, GridLoadError>> => {
      const products = await rows.load(productsQuery(query), call);
      if (!products.ok) return products;
      if (products.value.rows.length === 0) return { ok: true, value: treePage(products.value, []) };
      const variants = await rows.load(variantsQuery(query, products.value.rows), call);
      return variants.ok ? { ok: true, value: treeOf(products.value, variants.value) } : variants;
    },
    ...(peek === undefined
      ? {}
      : {
          peek: (query: GridQuery): GridPage<CatalogueEntry> | null => {
            const products = peek(productsQuery(query));
            if (products === null) return null;
            if (products.rows.length === 0) return treePage(products, []);
            const variants = peek(variantsQuery(query, products.rows));
            return variants === null ? null : treeOf(products, variants);
          },
        }),
    ...(preload === undefined || peek === undefined
      ? {}
      : {
          preload: (query: GridQuery): PromiseLike<void> | null => {
            const started = preload(productsQuery(query));
            return (
              started?.then((): PromiseLike<void> | undefined => {
                const products = peek(productsQuery(query));
                return products === null || products.rows.length === 0
                  ? undefined
                  : (preload(variantsQuery(query, products.rows)) ?? undefined);
              }) ?? null
            );
          },
        }),
  };
}

/** A typed change to the catalogue. Prices are whole sen. */
export type CatalogueEdit =
  | { readonly type: "catalogue.set-price"; readonly id: string; readonly price: number }
  | { readonly type: "catalogue.set-stock"; readonly id: string; readonly stock: number };

/** A product's stock as the sum of its variants', for every product among `rows` that has variants there. */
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

/** Applies one edit to the rows: the edited row changes, and every product's stock follows its variants'. */
export function applyCatalogueEdit(rows: readonly CatalogueRow[], edit: CatalogueEdit): readonly CatalogueRow[] {
  const edited = rows.map((row): CatalogueRow => {
    if (row.id !== edit.id) return row;
    return edit.type === "catalogue.set-price" ? { ...row, price: edit.price } : { ...row, stock: edit.stock };
  });
  return withProductStock(edited);
}

/** The changes that take `before` to `after` (the same rows, some edited): each row's new price or stock, or both. */
export function catalogueChanges(
  before: readonly CatalogueRow[],
  after: readonly CatalogueRow[],
): readonly ShowcaseRowChangeInput[] {
  const was = new Map(before.map((row): [string, CatalogueRow] => [row.id, row]));
  return after.flatMap((row): ShowcaseRowChangeInput[] => {
    const old = was.get(row.id);
    const changes = {
      ...(old?.price === row.price ? {} : { price: row.price }),
      ...(old?.stock === row.stock ? {} : { stock: row.stock }),
    };
    return Object.keys(changes).length === 0 ? [] : [{ datasetId: CATALOGUE_DATASET, rowId: row.id, changes, version: null }];
  });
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
  return formatResultText(formatCurrencyValue(sen, EXTRA_CURRENCY, MONEY_SPEC, EXTRA_LOCALE), String(sen));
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
 * Checks the draft for the row `id` against `rows` (the row with its product and variants) and, when it is sound,
 * turns it into edits. A product with variants has no stock of its own, so its draft's stock is not read. A field left
 * as it was makes no edit.
 */
export function catalogueEditsOf(rows: readonly CatalogueRow[], id: string, draft: CatalogueDraft): CatalogueDraftResult {
  const row = rows.find((each) => each.id === id);
  if (row === undefined) return { ok: false, errors: { price: "This row is no longer in the catalogue." } };
  const price = checkPrice(row, rows, draft.price);
  const stockProblem = ownsStock(row, rows) ? checkStock(draft.stock) : null;
  if (Number.isFinite(price) && stockProblem === null) {
    const edits: CatalogueEdit[] = [];
    const sen = Number(price);
    if (sen !== row.price) edits.push({ type: "catalogue.set-price", id, price: sen });
    const stock = draft.stock ?? row.stock;
    if (ownsStock(row, rows) && stock !== row.stock) edits.push({ type: "catalogue.set-stock", id, stock });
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

/** One line of a supplier's sheet: a SKU, and its price in ringgit, its stock, or both (`null` where the sheet is blank). */
export const SupplierLineSchema = z.object({
  sku: z.string().min(1),
  price: z.number().nullable(),
  stock: z.number().nullable(),
});

/** A line of a supplier's sheet, once read. */
export type SupplierLine = z.output<typeof SupplierLineSchema>;

/** What a column of a supplier's sheet can fill. */
const SUPPLIER_FIELDS: readonly ImportField[] = [
  { id: "sku", label: "SKU", type: "text", required: true },
  { id: "price", label: "Price (RM)", type: "number", aliases: ["price", "rm", "unit price"] },
  { id: "stock", label: "Stock", type: "number", aliases: ["qty", "quantity", "on hand"] },
];

/** A line the catalogue refused, with its row in the sheet and why. */
export interface RefusedLine {
  readonly sourceRow: number;
  readonly message: string;
}

/**
 * The catalogue after a supplier's lines, each checked in order with the form's rules (`catalogueEditsOf`) against
 * the catalogue as the lines before it left it, and applied when sound. A blank price or stock keeps the row's own; a
 * line for a SKU the rows do not have, or that breaks a rule, changes nothing and is refused with the reason.
 */
export function catalogueAfterImport(
  rows: readonly CatalogueRow[],
  lines: readonly { readonly sourceRow: number; readonly record: SupplierLine }[],
): { readonly rows: readonly CatalogueRow[]; readonly refused: readonly RefusedLine[] } {
  let current = rows;
  const refused: RefusedLine[] = [];
  for (const { sourceRow, record } of lines) {
    const row = current.find((each) => each.sku === record.sku);
    if (row === undefined) {
      refused.push({ sourceRow, message: `No product or variant has the SKU ${record.sku}.` });
      continue;
    }
    const result = catalogueEditsOf(current, row.id, {
      price: record.price ?? row.price / 100,
      stock: record.stock ?? row.stock,
    });
    if (result.ok) {
      current = result.edits.reduce(applyCatalogueEdit, current);
    } else {
      refused.push({
        sourceRow,
        message: [result.errors.price, result.errors.stock].filter((text) => text !== undefined).join(" "),
      });
    }
  }
  return { rows: current, refused };
}

/** How the catalogue reaches the API: the families (rows, products, variants) some SKUs name, and where edits go. */
export interface CatalogueServer {
  /** The rows the SKUs name, with their products and their variants, as the API holds them now. */
  readonly familiesOf: (skus: readonly string[], call: GridCallOptions) => Promise<ServedRows<CatalogueRow>>;
  /** Sends the changes; answers `null` once they are made, or why they were not. */
  readonly send: (changes: readonly ShowcaseRowChangeInput[]) => Promise<string | null>;
}

/**
 * The supplier sheet's committer: it reads from the API the rows the sheet's SKUs name (with their products and
 * variants), checks the lines against them, sends what changed, and answers the refused lines, so the import lists
 * them with their reasons. A read or a change the API refuses fails the whole import, which can be tried again.
 */
export function supplierSheetCommitter(server: CatalogueServer): ImportCommitter<SupplierLine> {
  return {
    supportsAtomic: false,
    commit: async (batch: CommitBatch<SupplierLine>, signal?: AbortSignal): Promise<CommitOutcome> => {
      const skus = [...new Set(batch.records.map(({ record }) => record.sku))];
      const found = await server.familiesOf(skus, signal === undefined ? {} : { signal });
      if (!found.ok) return { kind: "failed", message: found.reason, retryable: true };
      const outcome = catalogueAfterImport(found.rows, batch.records);
      const changes = catalogueChanges(found.rows, outcome.rows);
      const refused = changes.length === 0 ? null : await server.send(changes);
      return refused === null
        ? { kind: "committed", rejected: outcome.refused }
        : { kind: "failed", message: refused, retryable: true };
    },
  };
}

/**
 * The catalogue's way to the API over `rows` and `changes`: a family is read in three steps (the rows by SKU, then
 * their products and their variants by id), each matched by the API; edits are one command of `PATCH` requests, and
 * `sent` is told once the API has them, so the table reads its rows again.
 */
export function catalogueServer(
  rows: GridQueryPort<CatalogueRow>,
  changes: GridCommandPort<RowChangesCommand>,
  sent: () => void,
): CatalogueServer {
  return {
    familiesOf: async (skus, call): Promise<ServedRows<CatalogueRow>> => {
      const named = await servedRowsWhere(rows, oneOfFilter("sku", skus), "", call);
      if (!named.ok) return named;
      // Each named row's family: the row, its product, and every variant of either.
      const family = [
        ...new Set(named.rows.flatMap((row): string[] => (row.parentId === null ? [row.id] : [row.id, row.parentId]))),
      ];
      if (family.length === 0) return named;
      const kin: GridFilterGroup = {
        kind: "group",
        combinator: "or",
        children: [...oneOfFilter("id", family).children, ...oneOfFilter("parentId", family).children],
      };
      return servedRowsWhere(rows, kin, "", call);
    },
    send: async (edits): Promise<string | null> => {
      const result = await changes.execute({ type: "showcase.change-rows", commandId: crypto.randomUUID(), changes: edits }, {});
      if (result.kind !== "applied") return "The catalogue did not take the change. Try again.";
      sent();
      return null;
    },
  };
}

/**
 * A row the side sheet edits, with the product above it, the variants below it, and (for a variant) the product's
 * variants, as the table read them.
 */
export interface CatalogueFamily {
  readonly row: CatalogueRow;
  readonly product: CatalogueRow | null;
  readonly variants: readonly CatalogueRow[];
  readonly siblings: readonly CatalogueRow[];
}

/** A table row's family, read from what the sheet is handed; `null` for a row that is not a catalogue entry. */
export function familyOf<TRow>(original: TRow): CatalogueFamily | null {
  const entry = CatalogueEntrySchema.safeParse(original);
  if (!entry.success) return null;
  const { product, variants, siblings, ...row } = entry.data;
  return { row, product, variants, siblings };
}

/** A catalogue entry as the sheet reads one: the row, its product, and its variants (as plain rows). */
const CatalogueEntrySchema = CatalogueRowSchema.extend({
  product: CatalogueRowSchema.nullable(),
  variants: z.array(CatalogueRowSchema),
  siblings: z.array(CatalogueRowSchema),
});

/** The rows the form's rules read: the row, its product, its variants, and the product's other variants. */
function familyRows(family: CatalogueFamily): readonly CatalogueRow[] {
  const { row, product, variants, siblings } = family;
  const others = siblings.filter((sibling) => sibling.id !== row.id);
  return [row, ...(product === null ? [] : [product]), ...variants, ...others];
}

/** Saves edits of a family: answers `null` once the API has them, or why not. */
type CatalogueSave = (family: CatalogueFamily, edits: readonly CatalogueEdit[]) => Promise<string | null>;

/** How the side sheet's form saves; `null` outside a catalogue table. */
const CatalogueSaveContext = React.createContext<CatalogueSave | null>(null);

/**
 * The saver over `server`: the edits applied to the family (a product's stock follows its variants'), and each row
 * they change sent to the API. Nothing changed is nothing to send.
 */
export function catalogueSaver(server: CatalogueServer): CatalogueSave {
  return async (family, edits): Promise<string | null> => {
    const before = familyRows(family);
    const changes = catalogueChanges(before, edits.reduce(applyCatalogueEdit, before));
    return changes.length === 0 ? null : server.send(changes);
  };
}

/** The props of the side sheet's form. */
export interface CatalogueSheetFormProps {
  readonly family: CatalogueFamily | null;
  readonly close: () => void;
}

/** The price and stock of one row, checked before they are saved, and saved to the API. */
export function CatalogueSheetForm({ family, close }: CatalogueSheetFormProps): React.JSX.Element {
  const save = React.useContext(CatalogueSaveContext);
  const [price, setPrice] = React.useState<number | null>(family === null ? null : family.row.price / 100);
  const [stock, setStock] = React.useState<number | null>(family?.row.stock ?? null);
  const [errors, setErrors] = React.useState<CatalogueDraftErrors>({});
  const [saving, setSaving] = React.useState(false);
  const priceErrorId = React.useId();
  const stockErrorId = React.useId();
  if (save === null || family === null) {
    return <p className="px-4 text-sm text-muted-foreground">This row is no longer in the catalogue.</p>;
  }
  const { row, product, variants } = family;

  /** Checks the draft and saves it, or shows why not. */
  const submit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const result = catalogueEditsOf(familyRows(family), row.id, { price, stock });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setSaving(true);
    void save(family, result.edits).then((refused): void => {
      setSaving(false);
      if (refused === null) {
        close();
      } else {
        setErrors({ price: refused });
      }
    });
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
          {product === null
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
          Stock: {row.stock.toLocaleString(EXTRA_LOCALE)} units, the sum of its {variants.length} variants. Change a
          variant&apos;s stock to change it.
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          Save
        </Button>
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
    cell: analyticsCell(cellRenderer<CatalogueEntry, "currency">("currency", { currency: EXTRA_CURRENCY })),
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

/**
 * Sorting, the variants under their products, the name and SKU pinned, the side sheet's form, and the supplier sheet's
 * import through `sheet` (`parsers` read the file on the page where given, in a Web Worker otherwise).
 */
function catalogueFeatures(
  sheet: ImportCommitter<SupplierLine>,
  parsers: readonly ImportRecordParser[] | undefined,
): readonly DataTableFeature[] {
  return [
    sorting(),
    expanding({ rowLabel }),
    columnPinning(),
    sideSheet({
      rowLabel,
      render: (row, close): React.ReactNode => <CatalogueSheetForm key={row.id} family={familyOf(row.original)} close={close} />,
    }),
    importing({
      schema: SupplierLineSchema,
      fields: SUPPLIER_FIELDS,
      keyFields: ["sku"],
      formats: ["text", "xlsx"],
      mode: "partial",
      onImport: sheet,
      ...(parsers === undefined ? {} : { parsers }),
    }),
  ];
}

/** A product's variants, as its sub-rows. */
function variantsOf(entry: CatalogueEntry): readonly CatalogueEntry[] | undefined {
  return entry.variants.length === 0 ? undefined : entry.variants;
}

/** The props of the catalogue's example. */
export interface ProductCatalogueProps {
  /** In a test, the parsers that read a supplier's sheet on the page. */
  readonly importParsers?: readonly ImportRecordParser[];
}

/** Extra scenario E3: the catalogue's products with their variants, price and stock edited in a side sheet. */
export function DataTableExtraE03Example({ importParsers }: ProductCatalogueProps = {}): React.JSX.Element {
  const rows = useShowcaseDatasetSource(CATALOGUE_DATASET, CatalogueRowSchema);
  const changes = useRowChanges();
  // The tree is not watched, so a new one is how the table reads its rows again once the API has a change.
  const [tree, setTree] = React.useState((): GridQueryPort<CatalogueEntry> => catalogueTreeSource(rows));
  const server = React.useMemo(
    (): CatalogueServer =>
      catalogueServer(rows, changes, (): void => {
        setTree(catalogueTreeSource(rows, false));
      }),
    [rows, changes],
  );
  const save = React.useMemo((): CatalogueSave => catalogueSaver(server), [server]);
  const features = React.useMemo(
    (): readonly DataTableFeature[] => catalogueFeatures(supplierSheetCommitter(server), importParsers),
    [server, importParsers],
  );
  return (
    <ExtraScenario
      actions={
        <p className="text-sm text-muted-foreground">
          Open a row to change its price or stock, or import a supplier&apos;s sheet. A product&apos;s stock is the sum of its
          variants&apos;.
        </p>
      }
    >
      <CatalogueSaveContext.Provider value={save}>
        <DataTable
          source={tree}
          columns={COLUMNS}
          getRowId={(entry): string => entry.id}
          getSubRows={variantsOf}
          aria-label="Product catalogue"
          features={features}
          maxHeight={560}
          initialState={{ columnPinning: { start: ["name", "sku"], end: [] } }}
        />
      </CatalogueSaveContext.Provider>
    </ExtraScenario>
  );
}
