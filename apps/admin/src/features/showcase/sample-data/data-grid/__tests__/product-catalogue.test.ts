import { describe, expect, it } from "vite-plus/test";

import { productCatalogueDataset } from "../scenarios/product-catalogue";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E3, Product catalogue", () => {
  it("passes every dataset check", () => {
    checkDataset(productCatalogueDataset);
  });

  it("keeps variants under an existing product, with the product's stock their sum", () => {
    const rows = productCatalogueDataset.rows().toArray();
    const products = new Map(rows.filter((row): boolean => row.depth === 0).map((row): [string, typeof row] => [row.id, row]));
    for (const row of rows) {
      if (row.parentId === null) {
        expect(row.depth).toBe(0);
        const variants = rows.filter((candidate): boolean => candidate.parentId === row.id);
        expect(row.stock).toBe(variants.reduce((sum, variant): number => sum + variant.stock, 0));
      } else {
        expect(row.depth).toBe(1);
        expect(products.has(row.parentId)).toBe(true);
        expect(row.price).toBeGreaterThanOrEqual(products.get(row.parentId)?.price ?? Number.POSITIVE_INFINITY);
      }
    }
    // Any size is honoured exactly, even one that cuts a product's variants short.
    expect(productCatalogueDataset.rows({ size: 7 }).length).toBe(7);
    expect(productCatalogueDataset.rows({ size: 1 }).at(0)?.depth).toBe(0);
    expect(fingerprintOf(productCatalogueDataset)).toMatchInlineSnapshot(`"f4360fb6"`);
  });
});
