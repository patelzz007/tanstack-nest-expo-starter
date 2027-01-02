// A showcase table whose sort the API runs in a fixed shape (#51): a file list that keeps its folders first, say. The
// table still asks for the sort its headers show; `order` turns that into the sort the API runs, so the rows arrive in
// the right order and the browser never sorts them.
//
// This is the showcase's application layer: the examples call it, and only it knows how an order joins a query.

import type { GridQuery, GridSort, GridTreeQuery } from "@repo/contracts";
import type { GridQueryPort, GridQuerySnapshot, GridQueryWatch } from "@repo/query";
import * as React from "react";

/** How a table's sort becomes the sort the API runs. It must give each field once, as a query holds it. */
export type ShowcaseSortOrder = (sorting: readonly GridSort[]) => readonly GridSort[];

/** The query with its sort put in order; of tree rows, the same level. */
function orderedQuery<TQuery extends GridQuery>(query: TQuery, order: ShowcaseSortOrder): TQuery {
  return { ...query, sorting: [...order(query.sorting)] };
}

/** A watched read of the ordered port: every query it moves to is put in order as well. */
function orderedWatch<TRow>(watch: GridQueryWatch<TRow>, order: ShowcaseSortOrder): GridQueryWatch<TRow> {
  return {
    current: (): GridQuerySnapshot<TRow> => watch.current(),
    update: (query: GridQuery): void => watch.update(orderedQuery(query, order)),
    refresh: (): void => watch.refresh(),
    close: (): void => watch.close(),
  };
}

/** `port` with `order` applied to the sort of every query it reads, peeks, preloads and watches. */
export function orderShowcaseSource<TRow>(port: GridQueryPort<TRow>, order: ShowcaseSortOrder): GridQueryPort<TRow> {
  const { peek, preload, watch } = port;
  return {
    capabilities: port.capabilities,
    load: (query, options) => port.load(orderedQuery(query, order), options),
    ...(peek === undefined ? {} : { peek: (query: GridTreeQuery) => peek.call(port, orderedQuery(query, order)) }),
    ...(preload === undefined ? {} : { preload: (query: GridQuery) => preload.call(port, orderedQuery(query, order)) }),
    ...(watch === undefined
      ? {}
      : {
          watch: (query: GridQuery, listener: (snapshot: GridQuerySnapshot<TRow>) => void): GridQueryWatch<TRow> =>
            orderedWatch(watch.call(port, orderedQuery(query, order), listener), order),
        }),
  };
}

/**
 * A sort that puts `rankField` first, rising, ahead of the table's own sort, whichever way that runs: the lower ranks
 * (folders, say) stay on top. A sort the table asks for on `rankField` itself is left to the lead.
 */
export function rankedFirst(rankField: string): ShowcaseSortOrder {
  return (sorting: readonly GridSort[]): readonly GridSort[] => [
    { field: rankField, direction: "asc", nulls: "last" },
    ...sorting.filter(({ field }) => field !== rankField),
  ];
}

/**
 * A sort that puts `rankField` before `field` whenever the table sorts by `field`, the same way round: the lower ranks
 * (folders, say) lead a rising sort and trail a falling one, as one order reversed. Any other sort is left as it is.
 */
export function rankedWith(field: string, rankField: string): ShowcaseSortOrder {
  return (sorting: readonly GridSort[]): readonly GridSort[] =>
    sorting.flatMap((sort): readonly GridSort[] =>
      sort.field === field ? [{ field: rankField, direction: sort.direction, nulls: "last" }, sort] : [sort],
    );
}

/**
 * A sort that is `field`, rising, when the table asks for none: the rows' own order (an outline's, say). Any sort the
 * table asks for is left as it is.
 */
export function orderedByDefault(field: string): ShowcaseSortOrder {
  return (sorting: readonly GridSort[]): readonly GridSort[] =>
    sorting.length === 0 ? [{ field, direction: "asc", nulls: "last" }] : sorting;
}

/** The ordered read port, made again only when `port` or `order` changes: give an `order` made once, at module scope. */
export function useOrderedShowcaseSource<TRow>(port: GridQueryPort<TRow>, order: ShowcaseSortOrder): GridQueryPort<TRow> {
  return React.useMemo((): GridQueryPort<TRow> => orderShowcaseSource(port, order), [port, order]);
}
