// Translates a grid's sort order into the server's own (spec §5.4, §5.2: sort direction and null order are explicit).
// Only sortable fields of the catalog pass. The catalog's unique field ends every order, so that two rows never tie and
// pages never repeat or skip a row.
import type { GridSort } from "@repo/contracts";

import type { GridCatalog } from "./grid-catalog.js";
import { GridIssues, type GridTranslation } from "./grid-predicate.js";

/** One field of an order. Empty values go first or last whatever the direction, as Prisma's `nulls` puts them. */
export interface GridOrderKey {
  readonly field: string;
  readonly direction: "asc" | "desc";
  readonly nulls: "first" | "last";
}

/** The order of the rows, ending with the catalog's unique field. */
export type GridOrder = readonly GridOrderKey[];

/** The order a sort asks for, or the problems with it. `path` is where the sorting sits in the request. */
export function translateSorting<TRow>(
  sorting: readonly GridSort[],
  catalog: GridCatalog<TRow>,
  path: string,
): GridTranslation<GridOrder> {
  const issues = new GridIssues();
  sorting.forEach((sort: GridSort, index: number): void => {
    if (catalog.fields.get(sort.field)?.sortable !== true)
      issues.add(`${path}.${index}.field`, `No column ${sort.field} can be sorted`);
  });

  const order: GridOrderKey[] = sorting.map(({ field, direction, nulls }: GridSort): GridOrderKey => ({
    field,
    direction,
    nulls,
  }));
  const id = catalog.idField.name;
  const tieBreak: GridOrderKey[] = order.some((key: GridOrderKey): boolean => key.field === id)
    ? []
    : [{ field: id, direction: "asc", nulls: "last" }];

  return issues.result([...order, ...tieBreak]);
}
