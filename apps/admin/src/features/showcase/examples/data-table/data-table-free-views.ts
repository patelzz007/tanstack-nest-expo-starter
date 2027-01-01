// Views over a server source for the free examples that change which rows a directory lists (#51). The API serves
// the rows and keeps no record of a person's own list: it has no command to add or remove a member, nor an order of
// its own for them. So the example keeps that list in the page, and these ports read it through the API: rows to leave
// out go to the server as a filter, and a manual order is applied to the page the server sent.

import type { GridFacets, GridFilterNode, GridMatch, GridPage } from "@repo/contracts";
import type { GridFacetPort, GridLoadError, GridQueryPort, GridResult } from "@repo/ui-kit-logic";

/** `query` with the rows `hidden` names left out by the server: its own filter, and an `id` not among them. */
export function withoutIds<TMatch extends GridMatch>(query: TMatch, hidden: ReadonlySet<string>): TMatch {
  if (hidden.size === 0) return query;
  const condition: GridFilterNode = { kind: "condition", field: "id", operator: "notIn", values: [...hidden] };
  const { filter } = query;
  // Joined to an "and" group as one more child, so the tree grows no deeper; an "or" group goes under a new one.
  const children =
    filter === null ? [condition] : filter.combinator === "and" ? [...filter.children, condition] : [filter, condition];
  return { ...query, filter: { kind: "group", combinator: "and", children } };
}

/**
 * `port` with the rows `hidden` names left out, on the server: every query it sends asks for an `id` not in them. A
 * new set makes a new port, so the table reads its page again.
 */
export function withoutRows<TRow>(port: GridQueryPort<TRow>, hidden: ReadonlySet<string>): GridQueryPort<TRow> {
  return {
    capabilities: port.capabilities,
    load: (query, options): Promise<GridResult<GridPage<TRow>, GridLoadError>> => port.load(withoutIds(query, hidden), options),
    peek: (query): GridPage<TRow> | null => port.peek?.(withoutIds(query, hidden)) ?? null,
    preload: (query): PromiseLike<void> | null => port.preload?.(withoutIds(query, hidden)) ?? null,
  };
}

/** The rows of `page` in `order` (by the ids `idOf` reads); a row `order` does not name keeps its place after them. */
export function pageInOrder<TRow>(page: GridPage<TRow>, order: readonly string[], idOf: (row: TRow) => string): GridPage<TRow> {
  const place = new Map(order.map((id, index): [string, number] => [id, index]));
  const rank = (row: TRow): number => place.get(idOf(row)) ?? order.length;
  return { ...page, rows: page.rows.toSorted((left, right): number => rank(left) - rank(right)) };
}

/**
 * `port` with the rows of each page put in `order`, a manual order the person made. The same page the port holds
 * gives the same reordered page, so a table that reads it while rendering sees the same rows.
 */
export function withRowOrder<TRow>(
  port: GridQueryPort<TRow>,
  order: readonly string[],
  idOf: (row: TRow) => string,
): GridQueryPort<TRow> {
  const ordered = new WeakMap<GridPage<TRow>, GridPage<TRow>>();
  /** `page` in the order, made once per page. */
  const reorder = (page: GridPage<TRow>): GridPage<TRow> => {
    const known = ordered.get(page);
    if (known !== undefined) return known;
    const made = pageInOrder(page, order, idOf);
    ordered.set(page, made);
    return made;
  };
  return {
    capabilities: port.capabilities,
    load: async (query, options): Promise<GridResult<GridPage<TRow>, GridLoadError>> => {
      const result = await port.load(query, options);
      return result.ok ? { ok: true, value: reorder(result.value) } : result;
    },
    peek: (query): GridPage<TRow> | null => {
      const page = port.peek?.(query) ?? null;
      return page === null ? null : reorder(page);
    },
    preload: (query): PromiseLike<void> | null => port.preload?.(query) ?? null,
  };
}

/**
 * `port` with the rows `hidden` reads left out of every count, as `withoutRows` leaves them out of the pages. It reads
 * the set when it asks, so a port built once counts the rows listed then.
 */
export function withoutFacetRows(port: GridFacetPort, hidden: () => ReadonlySet<string>): GridFacetPort {
  return {
    facets: (request, options): Promise<GridResult<GridFacets, GridLoadError>> =>
      port.facets({ ...request, match: withoutIds(request.match, hidden()) }, options),
  };
}

/** The rows a directory leaves out now, for a port built once to read when it asks. */
export interface RowsLeftOut {
  readonly read: () => ReadonlySet<string>;
  readonly write: (next: ReadonlySet<string>) => void;
}

/** A holder of the rows left out, starting with `initial`. */
export function rowsLeftOut(initial: ReadonlySet<string>): RowsLeftOut {
  let current = initial;
  return {
    read: (): ReadonlySet<string> => current,
    write: (next: ReadonlySet<string>): void => {
      current = next;
    },
  };
}
