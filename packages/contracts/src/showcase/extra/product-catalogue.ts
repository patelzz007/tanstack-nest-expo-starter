// The rows of the showcase's product-catalogue dataset (extra scenario E3), as `/showcase-datasets/product-catalogue`
// serves them: products (depth 0) with their variants (depth 1, `parentId`). Prices are in sen.

import { z } from "zod";

/** One product or one of its variants. */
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
export type CatalogueRow = z.output<typeof CatalogueRowSchema>;
