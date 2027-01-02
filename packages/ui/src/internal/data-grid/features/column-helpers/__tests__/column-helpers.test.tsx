import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import type { GridColumnDef } from "@repo/ui/internal/data-grid";
import {
  GRID_COLUMN_MAX_DEPTH,
  gridColumnDefId,
  isGridGroupColumnDef,
} from "@repo/ui/internal/data-grid/features/column-helpers/column-defs";
import {
  createDataTableColumnHelper,
  readDynamicField,
  withAccess,
  type GridDynamicValue,
} from "@repo/ui/internal/data-grid/features/column-helpers/column-helpers";
import { describe, expect, it } from "vite-plus/test";

interface Order {
  readonly id: string;
  readonly price: number;
  readonly quantity: number;
  readonly customer: { readonly name: string };
}

const helper = createDataTableColumnHelper<Order>();

/** A chain of `levels` groups around one leaf, the outermost first. */
function nested(levels: number): GridColumnDef<Order> {
  let column: GridColumnDef<Order> = { accessorKey: "id", header: "Id" };
  for (let level = levels; level > 0; level--)
    column = { id: `g${String(level)}`, header: `G${String(level)}`, columns: [column] };
  return column;
}

/** The access marks of a column and its descendants, outermost first. */
function marks(column: GridColumnDef<Order> | undefined): readonly (string | undefined)[] {
  const all: (string | undefined)[] = [];
  for (let current = column; current !== undefined; current = isGridGroupColumnDef(current) ? current.columns.at(0) : undefined) {
    all.push(current.meta?.access);
  }
  return all;
}

describe("column definitions", () => {
  it("derives a definition's id as TanStack does", () => {
    expect(gridColumnDefId<Order>({ id: "x", accessorKey: "price" })).toBe("x");
    expect(gridColumnDefId<Order>({ accessorKey: "customer.name" })).toBe("customer_name");
    expect(gridColumnDefId<Order>({ header: "Notes", cell: () => null })).toBe("Notes");
    expect(gridColumnDefId<Order>({ id: "", header: () => "Notes" })).toBe("");
    expect(gridColumnDefId<Order>({ header: "", cell: () => null })).toBe("");
    expect(isGridGroupColumnDef<Order>({ id: "g", columns: [] })).toBe(true);
    expect(isGridGroupColumnDef<Order>({ accessorKey: "id" })).toBe(false);
  });
});

describe("createDataTableColumnHelper", () => {
  it("keeps TanStack's accessor, display and group helpers", () => {
    const price = helper.accessor("price", { header: "Price" });
    expect(price).toEqual({ accessorKey: "price", header: "Price" });
    expect(helper.display({ id: "actions" })).toEqual({ id: "actions" });
    expect(helper.group({ id: "money", columns: helper.columns([price]) })).toEqual({ id: "money", columns: [price] });
  });

  it("builds a read-only computed column labelled by its header", () => {
    const total = helper.computed("total", { header: "Total", compute: (order: Order) => order.price * order.quantity });
    expect(total.id).toBe("total");
    expect(total.meta).toEqual({ label: "Total", readOnly: true });
  });

  it("builds a template column that does not sort", () => {
    const badge = helper.template("badge", { header: "Badge", render: (order: Order) => order.id, meta: { align: "center" } });
    expect(badge).toMatchObject({ id: "badge", enableSorting: false, meta: { label: "Badge", align: "center" } });
  });

  it("builds dynamic columns from usable fields only, numbers at the end, and reports the rest", () => {
    const warnings = createMemoryGridWarnings();
    const columns = createDataTableColumnHelper<Readonly<Record<string, GridDynamicValue>>>().dynamic(
      [
        { id: "name", label: "Name", kind: "text" },
        { id: "amount", label: "Amount", kind: "number" },
        { id: " ", label: "Blank", kind: "text" },
      ],
      readDynamicField,
      { warnings },
    );
    expect(columns.map((column) => [column.id, column.meta?.align])).toEqual([
      ["name", undefined],
      ["amount", "end"],
    ]);
    expect(warnings.list()).toEqual([
      { code: "invalid-option", subject: "dynamic[2]", message: "A dynamic column needs an id, a label and a kind." },
    ]);
    expect(createDataTableColumnHelper<Order>().dynamic([{ id: "", label: "x", kind: "text" }], () => null)).toEqual([]);
  });

  it("reads a dynamic row's own fields only", () => {
    const row: Readonly<Record<string, GridDynamicValue>> = { name: "Ada" };
    expect(readDynamicField(row, "name")).toBe("Ada");
    expect(readDynamicField(row, "__proto__")).toBeUndefined();
    expect(readDynamicField(row, "constructor")).toBeUndefined();
  });
});

describe("withAccess", () => {
  const columns: readonly GridColumnDef<Order>[] = [
    { accessorKey: "id", header: "Id" },
    {
      id: "money",
      header: "Money",
      columns: [
        { accessorKey: "price", header: "Price" },
        { accessorKey: "quantity", header: "Quantity" },
      ],
    },
    { id: "secret", header: "Secret", columns: [{ accessorKey: "customer.name", header: "Customer" }] },
    { id: "drawn", header: () => "Drawn", accessorFn: (order: Order) => order.id },
  ];

  it("marks each column visible or hidden, leaving hidden children out of their group", () => {
    const hidden = new Set(["quantity", "customer_name"]);
    const result = withAccess(columns, (id: string) => !hidden.has(id));
    expect(result.map((column) => column.meta?.access)).toEqual(["visible", "visible", "hidden", "visible"]);
    const money = result.at(1);
    expect(money !== undefined && isGridGroupColumnDef(money) ? money.columns.map((column) => column.id ?? "") : []).toEqual([
      "",
    ]);
    expect(money !== undefined && isGridGroupColumnDef(money) ? money.columns.at(0)?.meta?.access : undefined).toBe("visible");
  });

  it("hides a group the person may not see, whatever its columns", () => {
    expect(withAccess(columns, (id: string) => id !== "money").at(1)?.meta?.access).toBe("hidden");
  });

  it("stops at the depth limit and marks the deepest group by itself", () => {
    const deep = withAccess([nested(GRID_COLUMN_MAX_DEPTH + 1)], (id: string) => id !== "id");
    const all = marks(deep.at(0));
    expect(all).toHaveLength(GRID_COLUMN_MAX_DEPTH + 2);
    expect(all.at(GRID_COLUMN_MAX_DEPTH)).toBe("visible");
    expect(all.at(-1)).toBeUndefined();
  });
});
