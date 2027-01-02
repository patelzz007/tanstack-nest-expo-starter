// A showcase table that shows part of a dataset (#51): a filter bar outside the table, the revisions of one open row,
// a folder of a file tree. The part is a fixed filter, a `scope`, that the server applies with the table's own filter,
// so the API still sorts, searches, pages and counts; the browser never filters rows.
//
// This is the showcase's application layer: the examples call it, and only it knows how a scope joins a query.

import type { GridFacetRequest, GridFilterGroup, GridQuery } from "@repo/contracts";
import type { GridFacetPort, GridQueryPort, GridQuerySnapshot, GridQueryWatch } from "@repo/query";
import * as React from "react";

/**
 * The table's filter with the scope joined to it by `and`. A table filter that is itself an `and` group takes the
 * scope's conditions beside its own, so the tree gets no deeper; an `or` group becomes one child of a new `and` group.
 */
export function withShowcaseScope(filter: GridFilterGroup | null, scope: GridFilterGroup | null): GridFilterGroup | null {
  if (scope === null) return filter;
  if (filter === null) return scope;
  const scoped = scope.combinator === "and" ? scope.children : [scope];
  const own = filter.combinator === "and" ? filter.children : [filter];
  return { kind: "group", combinator: "and", children: [...scoped, ...own] };
}

/** The query with the scope joined to its filter. */
function scopedQuery(query: GridQuery, scope: GridFilterGroup | null): GridQuery {
  return { ...query, filter: withShowcaseScope(query.filter, scope) };
}

/** A watched read of the scoped port: every query it moves to is scoped as well. */
function scopedWatch<TRow>(watch: GridQueryWatch<TRow>, scope: GridFilterGroup | null): GridQueryWatch<TRow> {
  return {
    current: (): GridQuerySnapshot<TRow> => watch.current(),
    update: (query: GridQuery): void => watch.update(scopedQuery(query, scope)),
    refresh: (): void => watch.refresh(),
    close: (): void => watch.close(),
  };
}

/**
 * `port` with `scope` joined to every query it reads, peeks, preloads and watches. Without a scope it is `port` itself.
 * A `peek`, `preload` or `watch` the port lacks stays absent.
 */
export function scopeShowcaseSource<TRow>(port: GridQueryPort<TRow>, scope: GridFilterGroup | null): GridQueryPort<TRow> {
  if (scope === null) return port;
  const { peek, preload, watch } = port;
  return {
    capabilities: port.capabilities,
    load: (query, options) => port.load(scopedQuery(query, scope), options),
    ...(peek === undefined ? {} : { peek: (query: GridQuery) => peek.call(port, scopedQuery(query, scope)) }),
    ...(preload === undefined ? {} : { preload: (query: GridQuery) => preload.call(port, scopedQuery(query, scope)) }),
    ...(watch === undefined
      ? {}
      : {
          watch: (query: GridQuery, listener: (snapshot: GridQuerySnapshot<TRow>) => void): GridQueryWatch<TRow> =>
            scopedWatch(watch.call(port, scopedQuery(query, scope), listener), scope),
        }),
  };
}

/** `port` counting values among the scoped matches only. Without a scope it is `port` itself. */
export function scopeShowcaseFacets(port: GridFacetPort, scope: GridFilterGroup | null): GridFacetPort {
  if (scope === null) return port;
  return {
    facets: (request: GridFacetRequest, options) =>
      port.facets({ ...request, match: { ...request.match, filter: withShowcaseScope(request.match.filter, scope) } }, options),
  };
}

/**
 * The scoped read port, made again only when `port` or `scope` changes: keep `scope` in state or a memo, so a render
 * that changes nothing keeps the same port and the table does not read again.
 */
export function useScopedShowcaseSource<TRow>(port: GridQueryPort<TRow>, scope: GridFilterGroup | null): GridQueryPort<TRow> {
  return React.useMemo((): GridQueryPort<TRow> => scopeShowcaseSource(port, scope), [port, scope]);
}

/** The scoped facet port, made again only when `port` or `scope` changes. */
export function useScopedShowcaseFacets(port: GridFacetPort, scope: GridFilterGroup | null): GridFacetPort {
  return React.useMemo((): GridFacetPort => scopeShowcaseFacets(port, scope), [port, scope]);
}
