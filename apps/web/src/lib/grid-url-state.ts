// The data grid's address bar on TanStack Router (#51, FIL-017; answer 14): this app's adapter of `GridUrlState`
// from `@repo/ui-kit-logic`. `@repo/ui` never imports a router, so each app hands its grids this adapter. The grid
// writes text; the router keeps search values as JSON, so a number stays `page=2` in the address rather than
// `page=%222%22`, and a filter stays one readable JSON value.

import type { JsonValue } from "@repo/contracts";
import type { GridUrlParams, GridUrlState } from "@repo/ui-kit-logic";
import { type AnyRouter, useRouter } from "@tanstack/react-router";
import { useMemo } from "react";
import { z } from "zod";

const TextSchema = z.string();

/** A search value as the router parsed it, as the text the grid wrote. */
function textOf(value: JsonValue): string {
  const text = TextSchema.safeParse(value);
  return text.success ? text.data : JSON.stringify(value);
}

/** The value to give the router for a text: the JSON it spells, unless that is a string, so it reads back the same. */
function valueOf(text: string): JsonValue {
  try {
    const parsed: JsonValue = JSON.parse(text);
    return !TextSchema.safeParse(parsed).success && JSON.stringify(parsed) === text ? parsed : text;
  } catch {
    return text;
  }
}

/**
 * The grid's parameters `names` of a search the router parsed, as the text the grid wrote: what a route's loader reads
 * to prefetch the query of a shared link.
 */
export function gridUrlParamsOf(
  search: Readonly<Record<string, JsonValue | undefined>>,
  names: readonly string[],
): GridUrlParams {
  return new Map(
    names.flatMap((name: string): [string, string][] => {
      const value = new Map(Object.entries(search)).get(name);
      return value === undefined ? [] : [[name, textOf(value)]];
    }),
  );
}

/**
 * The grid's parameters `names` in the router's address. Writing keeps every other parameter, the path and the hash,
 * and does not scroll. Reading goes to the history itself, so it is current even before the router has loaded.
 */
export function createRouterGridUrlState(router: AnyRouter, names: readonly string[]): GridUrlState {
  const owned = new Set(names);

  /** Every search parameter of the address, as the router parses them. */
  const search = (): Map<string, JsonValue> => {
    const parsed: Record<string, JsonValue> = router.options.parseSearch(router.history.location.search);
    return new Map(Object.entries(parsed));
  };

  /** The grid's own parameters of the address. */
  const read = (): GridUrlParams => gridUrlParamsOf(Object.fromEntries(search()), names);

  return {
    read,
    write: (params: GridUrlParams, options: { readonly replace: boolean }): void => {
      const next = Object.fromEntries([
        ...[...search()].filter(([name]): boolean => !owned.has(name)),
        ...[...params].flatMap(([name, text]): [string, JsonValue][] => (owned.has(name) ? [[name, valueOf(text)]] : [])),
      ]);
      const { pathname, hash } = router.history.location;
      const href = `${pathname}${router.options.stringifySearch(next)}${hash}`;
      void router.navigate({ href, replace: options.replace, resetScroll: false });
    },
    subscribe: (listener: (params: GridUrlParams) => void): (() => void) =>
      router.history.subscribe((): void => listener(read())),
  };
}

/** The address bar for a grid of this app, holding the grid's parameters `names` (`gridUrlParamNames(prefix)`). */
export function useGridUrlState(names: readonly string[]): GridUrlState {
  const router = useRouter();
  const key = names.join("\n");
  return useMemo((): GridUrlState => createRouterGridUrlState(router, key.split("\n")), [router, key]);
}
