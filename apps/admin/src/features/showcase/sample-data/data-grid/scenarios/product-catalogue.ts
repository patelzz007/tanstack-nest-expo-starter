// Extra scenario E3, Product catalogue: products with their variants as sub-rows (`parentId`, `depth`), editable price
// and stock, and a status. A product's stock is the sum of its variants'; a product without variants keeps none.

import { z } from "zod";

import { defineSampleDataset } from "../toolkit/sample-dataset";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { instantBetween, SAMPLE_AS_OF_MS, SAMPLE_WINDOW_START_MS } from "../toolkit/sample-time";
import { moneyBetween, recordId, SAMPLE_CURRENCY, sampleSku } from "../toolkit/sample-values";

const CATEGORIES: NonEmptyList<{ readonly name: string; readonly code: string }> = [
  { name: "Kitchen", code: "KT" },
  { name: "Living", code: "LV" },
  { name: "Outdoor", code: "OD" },
  { name: "Stationery", code: "ST" },
  { name: "Bags", code: "BG" },
];
const NAMES: NonEmptyList<string> = ["Pandan", "Monsoon", "Highland", "Batik", "Rattan", "Lantern", "Orchid", "Teak", "Kopi"];
const NOUNS: NonEmptyList<string> = ["Kettle", "Tote", "Lamp", "Mug", "Cushion", "Notebook", "Tray", "Backpack", "Planter"];
const COLOURS: NonEmptyList<string> = ["Teal", "Sand", "Charcoal", "Ivory", "Jade", "Rust"];
const SIZES: NonEmptyList<string> = ["S", "M", "L", "XL"];

/** One product (depth 0) or one of its variants (depth 1). Prices are in sen. */
export const CatalogueRowSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  depth: z.int().min(0).max(1),
  sku: z.string(),
  name: z.string(),
  category: z.string(),
  colour: z.string().nullable(),
  size: z.string().nullable(),
  price: z.int().min(0),
  stock: z.int().min(0),
  status: z.enum(["active", "draft", "archived"]),
  updatedAt: z.int(),
});

/** One catalogue row. */
export type CatalogueRow = z.output<typeof CatalogueRowSchema>;

/** One product and up to `room - 1` variants, within `room` rows. */
function productOf(random: SampleRandom, serial: number, room: number): CatalogueRow[] {
  const category = random.pick(CATEGORIES);
  const name = `${random.pick(NAMES)} ${random.pick(NOUNS)}`;
  const id = recordId("PRD", serial, 4);
  const price = moneyBetween(random, 15, 650);
  const status = random.weighted<CatalogueRow["status"]>([
    { value: "active", weight: 8 },
    { value: "draft", weight: 1 },
    { value: "archived", weight: 1 },
  ]);
  const variants = Array.from({ length: Math.min(random.integer(1, 4), room - 1) }, (_, index): CatalogueRow => {
    const colour = random.pick(COLOURS);
    const size = random.pick(SIZES);
    return {
      id: `${id}-${String(index + 1)}`,
      parentId: id,
      depth: 1,
      sku: sampleSku(random, category.code),
      name: `${name}, ${colour}, ${size}`,
      category: category.name,
      colour,
      size,
      price: price + moneyBetween(random, 0, 40),
      stock: random.integer(0, 400),
      status,
      updatedAt: instantBetween(random, SAMPLE_WINDOW_START_MS, SAMPLE_AS_OF_MS),
    };
  });
  const product: CatalogueRow = {
    id,
    parentId: null,
    depth: 0,
    sku: sampleSku(random, category.code),
    name,
    category: category.name,
    colour: null,
    size: null,
    price,
    stock: variants.reduce((sum, variant): number => sum + variant.stock, 0),
    status,
    updatedAt: instantBetween(random, SAMPLE_WINDOW_START_MS, SAMPLE_AS_OF_MS),
  };
  return [product, ...variants];
}

/** `size` rows: products, each followed by its variants. */
function generate(random: SampleRandom, size: number): CatalogueRow[] {
  const rows: CatalogueRow[] = [];
  let serial = 0;
  while (rows.length < size) {
    serial += 1;
    rows.push(...productOf(random, serial, size - rows.length));
  }
  return rows;
}

/** Extra scenario E3's dataset. */
export const productCatalogueDataset = defineSampleDataset<CatalogueRow>({
  scenario: {
    id: "product-catalogue",
    number: "E3",
    title: "Product catalogue",
    catalogue: "extra",
    entry: "DataTable",
    preset: "inventory",
  },
  mode: "eager",
  rowSchema: CatalogueRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 90,
  maxSize: 1500,
  columns: [
    { id: "name", header: "Product", renderer: "avatar", pin: "left" },
    { id: "sku", header: "SKU", renderer: "text", pin: "left" },
    { id: "category", header: "Category", renderer: "badge" },
    { id: "colour", header: "Colour", renderer: "text" },
    { id: "size", header: "Size", renderer: "text" },
    {
      id: "price",
      header: "Price",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      editable: true,
    },
    { id: "stock", header: "Stock", renderer: "number", format: { type: "number" }, aggregation: "sum", editable: true },
    { id: "status", header: "Status", renderer: "status" },
    { id: "updatedAt", header: "Updated", renderer: "date", format: { type: "relativeTime" } },
  ],
  generate,
});
