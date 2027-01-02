"use client";

// The pivot of a DataTable (#51, round 2): computed by the server, through the pivot source the table makes of its
// analytics port (`analyticsPivotSource`), and never in the browser. The configuration is checked against the table's
// columns first (`resolvePivotConfig`, in the load: an unknown field, an aggregator the server lacks, a sort on an aggregate the
// pivot does not compute), each problem told once as a warning. A server render waits for the answers
// (`preloadServerPivot`), which the page then carries, so the pivot is read from what the source holds
// (`peekServerPivot`) and a hydrated page does not ask again. While a new answer loads, the last one stays on screen,
// marked as refreshing, so a control that was pressed keeps focus.

import {
  gridWarning,
  type GridWarnings,
  iso4217CurrencyMinorUnitLookup,
  loadServerPivot,
  peekServerPivot,
  type PivotConfig,
  type PivotFieldSet,
  type PivotResult,
  preloadServerPivot,
  type ServerPivotLoadResult,
  type ServerPivotOptions,
  type ServerPivotResult,
  type ServerPivotSource,
} from "@repo/ui-kit-logic";
import type { Column, ReactTable, RowData } from "@tanstack/react-table";
import * as React from "react";
import { z } from "zod";

import type { GridTableFeatures } from "../../grid-feature";
import type { GridFeatureConfig } from "../../grid-types";
import type { AnalyticsMeasure } from "../aggregation/aggregation";
import { columnLabel } from "../analytics/use-grouped-model";
import type { PivotLabels } from "./pivot-labels";

/** A field the pivot panel offers. */
export interface PivotFieldOption {
  readonly id: string;
  readonly label: string;
}

/** Where the pivot is: nothing to aggregate yet, loading, failed, or ready (and maybe refreshing). */
export type PivotModelState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "failed"; readonly issues: readonly string[] }
  | {
      readonly status: "ready";
      readonly result: PivotResult;
      readonly serverTruncated: { readonly hiddenGroups: number; readonly hiddenRows: number } | null;
      /** Whether this is the last answer, shown while the one for the current configuration loads. */
      readonly refreshing: boolean;
    };

/** The pivot, the fields it may use, and a way to load it again after a failure. */
export interface PivotModel {
  readonly state: PivotModelState;
  readonly dimensions: readonly PivotFieldOption[];
  readonly values: readonly PivotFieldOption[];
  readonly retry: () => void;
}

/** What {@link usePivotModel} reads. */
export interface PivotModelInput<TData extends RowData> {
  readonly table: ReactTable<GridTableFeatures, TData>;
  readonly config: Partial<GridFeatureConfig>;
  readonly pivot: PivotConfig;
  readonly source: ServerPivotSource | undefined;
  readonly warnings: GridWarnings;
  readonly labels: PivotLabels;
}

/** The fields of the pivot, built from the table's columns. */
interface PivotFields {
  readonly fields: PivotFieldSet;
  readonly dimensions: readonly PivotFieldOption[];
  readonly values: readonly PivotFieldOption[];
}

/** The fields: the allowed dimension columns group, the value columns aggregate (the measures, else every column). */
function buildFields<TData extends RowData>(
  table: ReactTable<GridTableFeatures, TData>,
  config: Partial<GridFeatureConfig>,
): PivotFields {
  const columns = table.getAllLeafColumns();
  const measures = (config.aggregation?.measures ?? []).map((measure: AnalyticsMeasure): string => measure.columnId);
  const dimensionIds = new Set(config.pivoting?.dimensions ?? columns.map((column) => column.id));
  const valueIds = new Set(config.pivoting?.values ?? (measures.length > 0 ? measures : columns.map((column) => column.id)));
  const options = (ids: ReadonlySet<string>): PivotFieldOption[] =>
    columns
      .filter((column: Column<GridTableFeatures, TData>): boolean => ids.has(column.id))
      .map((column: Column<GridTableFeatures, TData>): PivotFieldOption => ({ id: column.id, label: columnLabel(column) }));
  return {
    fields: { dimensions: dimensionIds, measures: valueIds },
    dimensions: options(dimensionIds),
    values: options(valueIds),
  };
}

/** Why a load rejected, as text. */
function reasonText(reason: Error | string | null): string {
  const error = z.instanceof(Error).safeParse(reason);
  return error.success ? error.data.message : String(reason);
}

/** One server pivot request: the source, the configuration and the attempt (a retry asks again). */
interface PivotRequest {
  readonly source: ServerPivotSource | undefined;
  readonly pivot: PivotConfig;
  readonly attempt: number;
}

/** A load's outcome as the model shows it. */
function stateOf(loaded: ServerPivotLoadResult): PivotModelState {
  return loaded.ok ? readyState(loaded.value, false) : { status: "failed", issues: loaded.issues };
}

/** A pivot ready to draw. */
function readyState(result: ServerPivotResult, refreshing: boolean): PivotModelState {
  return { status: "ready", result, serverTruncated: result.serverTruncated, refreshing };
}

/** The same state, shown while a newer one loads: a ready pivot marked as refreshing, anything else as loading. */
function whileLoading(state: PivotModelState): PivotModelState {
  return state.status === "ready" ? { ...state, refreshing: true } : { status: "loading" };
}

/** Nothing to follow: whether the render is on the server never changes while it runs. */
function subscribeToNothing(): () => void {
  return (): void => undefined;
}

/** In the browser, after hydration. */
function renderedInBrowser(): boolean {
  return false;
}

/** On the server, and while the browser hydrates what it rendered. */
function renderedOnServer(): boolean {
  return true;
}

/** Tells each of a pivot's warnings once, as the grid's warnings. */
function warnAll(warnings: GridWarnings, result: PivotResult): void {
  for (const warning of result.warnings) warnings.warn(gridWarning("invalid-option", "pivoting", warning.message));
}

/** The pivot of the table, from its server. */
export function usePivotModel<TData extends RowData>(input: PivotModelInput<TData>): PivotModel {
  const { table, config, pivot, source, warnings, labels } = input;
  const [fields] = React.useState(() => buildFields(table, config));
  const hasValues = pivot.values.length > 0;
  const options = React.useMemo(
    (): ServerPivotOptions => ({ lookup: iso4217CurrencyMinorUnitLookup, fields: fields.fields }),
    [fields],
  );

  // Each load answers one request (a source, a configuration, an attempt); an answer to an older one is not shown.
  const [attempt, setAttempt] = React.useState(0);
  const request = React.useMemo((): PivotRequest => ({ source, pivot, attempt }), [source, pivot, attempt]);
  const asked = source !== undefined && hasValues;

  // On the server (and while hydrating what it rendered) the render waits for every answer, then reads them.
  const serverSide = React.useSyncExternalStore(subscribeToNothing, renderedInBrowser, renderedOnServer);
  const pending =
    serverSide && source !== undefined && hasValues && attempt === 0 ? preloadServerPivot(source, pivot, options) : null;
  if (pending !== null) React.use(pending);
  const held = React.useMemo(
    (): ServerPivotLoadResult | null =>
      request.source === undefined || request.attempt > 0 ? null : peekServerPivot(request.source, request.pivot, options),
    [request, options],
  );

  const [loaded, setLoaded] = React.useState<{ readonly request: PivotRequest; readonly state: PivotModelState } | null>(null);
  // A held answer is also kept as the last one (adjusted during render, as React does for state derived from props), so
  // a newer configuration the source does not hold shows it, refreshing, while it loads.
  if (held !== null && loaded?.request !== request) setLoaded({ request, state: stateOf(held) });
  React.useEffect((): (() => void) | undefined => {
    const { source: server, pivot: configuration } = request;
    if (server === undefined || configuration.values.length === 0) return undefined;
    if (held !== null) {
      // Read from what the source holds: nothing to ask, but its warnings are told as a load's are.
      if (held.ok) warnAll(warnings, held.value);
      return undefined;
    }
    const controller = new AbortController();
    /** Keeps an answer, unless a newer request replaced this one. */
    const settle = (state: PivotModelState): void => {
      if (!controller.signal.aborted) setLoaded({ request, state });
    };
    loadServerPivot(server, configuration, { ...options, signal: controller.signal }).then(
      (answer: ServerPivotLoadResult): void => {
        if (!controller.signal.aborted && answer.ok) warnAll(warnings, answer.value);
        settle(stateOf(answer));
      },
      (reason: Error | string | null): void => settle({ status: "failed", issues: [reasonText(reason)] }),
    );
    return (): void => controller.abort();
  }, [request, held, options, warnings]);

  /** What is shown: the answer to this request, or the last one while this one loads. */
  const current = (): PivotModelState => {
    if (loaded === null) return held === null ? { status: "loading" } : stateOf(held);
    return loaded.request === request ? loaded.state : whileLoading(loaded.state);
  };
  const state: PivotModelState = !hasValues
    ? { status: "idle" }
    : !asked
      ? { status: "failed", issues: [labels.noSource] }
      : current();
  return {
    state,
    dimensions: fields.dimensions,
    values: fields.values,
    retry: (): void => setAttempt((previous) => previous + 1),
  };
}
