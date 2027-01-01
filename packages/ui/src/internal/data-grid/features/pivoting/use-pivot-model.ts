"use client";

// The pivot of a DataTable: computed from the table's filtered, sorted rows by the domain's `pivotRows`, memoised on
// (rows, configuration), or loaded from the server through the GridAggregateSource port. Either way the view gets a
// PivotResult, so one table draws both.

import {
  gridWarning,
  type GridWarnings,
  iso4217CurrencyMinorUnitLookup,
  loadServerPivot,
  type NumericCellInput,
  type PivotConfig,
  type PivotField,
  type PivotResult,
  pivotRows,
  type ServerPivotSource,
} from "@repo/ui-kit-logic";
import type { Column, ReactTable, RowData } from "@tanstack/react-table";
import * as React from "react";
import { z } from "zod";

import type { GridTableFeatures } from "../../grid-feature";
import type { GridFeatureConfig } from "../../grid-types";
import type { AnalyticsMeasure } from "../aggregation/aggregation";
import { numericInput, readCell } from "../analytics/cell-values";
import { columnLabel, domainMeasure, type GridRow } from "../analytics/use-grouped-model";

/** A field the pivot panel offers. */
export interface PivotFieldOption {
  readonly id: string;
  readonly label: string;
}

/** Where the pivot is: nothing to aggregate yet, loading, failed, or ready. */
export type PivotModelState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "failed"; readonly issues: readonly string[] }
  | {
      readonly status: "ready";
      readonly result: PivotResult;
      readonly serverTruncated: { readonly hiddenGroups: number; readonly hiddenRows: number } | null;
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
}

/** The fields of the pivot, built from the table's columns. */
interface PivotFields<TData extends RowData> {
  readonly fields: readonly PivotField<GridRow<TData>>[];
  readonly dimensions: readonly PivotFieldOption[];
  readonly values: readonly PivotFieldOption[];
}

/** The fields: every allowed dimension column groups by its value; every value column aggregates as its measure. */
function buildFields<TData extends RowData>(
  table: ReactTable<GridTableFeatures, TData>,
  config: Partial<GridFeatureConfig>,
): PivotFields<TData> {
  const columns = table.getAllLeafColumns();
  const measures = new Map(
    (config.aggregation?.measures ?? []).map((measure: AnalyticsMeasure): [string, AnalyticsMeasure] => [
      measure.columnId,
      measure,
    ]),
  );
  const dimensionIds = new Set(config.pivoting?.dimensions ?? columns.map((column) => column.id));
  const valueIds = new Set(
    config.pivoting?.values ?? (measures.size > 0 ? [...measures.keys()] : columns.map((column) => column.id)),
  );
  const fields = columns.flatMap((column: Column<GridTableFeatures, TData>): PivotField<GridRow<TData>>[] => {
    const id = column.id;
    if (!dimensionIds.has(id) && !valueIds.has(id)) {
      return [];
    }
    const measure = measures.get(id);
    const read = (row: GridRow<TData>): NumericCellInput => numericInput(readCell(row, id));
    return [
      {
        id,
        dimension: dimensionIds.has(id) ? (row: GridRow<TData>) => readCell(row, id) : undefined,
        measure: valueIds.has(id)
          ? measure === undefined
            ? { kind: "decimal", read }
            : domainMeasure<TData>(measure)
          : undefined,
      },
    ];
  });
  const options = (ids: ReadonlySet<string>): PivotFieldOption[] =>
    columns.filter((column) => ids.has(column.id)).map((column) => ({ id: column.id, label: columnLabel(column) }));
  return { fields, dimensions: options(dimensionIds), values: options(valueIds) };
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

/** Whether two requests ask a server the same, whatever groups each has collapsed. */
function sameAnswers(left: PivotRequest, right: PivotRequest): boolean {
  const { collapsed: _left, ...leftPivot } = left.pivot;
  const { collapsed: _right, ...rightPivot } = right.pivot;
  return (
    left.source === right.source && left.attempt === right.attempt && JSON.stringify(leftPivot) === JSON.stringify(rightPivot)
  );
}

/** The pivot of the table, local or from the server. */
export function usePivotModel<TData extends RowData>(input: PivotModelInput<TData>): PivotModel {
  const { table, config, pivot, source, warnings } = input;
  const [fields] = React.useState(() => buildFields(table, config));
  const rows = table.getPrePaginatedRowModel().rows;
  const hasValues = pivot.values.length > 0;

  const local = React.useMemo((): PivotResult | null => {
    if (source !== undefined || !hasValues) {
      return null;
    }
    const result = pivotRows(rows, pivot, { fields: fields.fields });
    for (const warning of result.warnings) warnings.warn(gridWarning("invalid-option", "pivoting", warning.message));
    return result;
  }, [rows, pivot, fields, source, hasValues, warnings]);

  // Each load answers one request (a source, a configuration, an attempt); an answer to an older one is not shown.
  const [attempt, setAttempt] = React.useState(0);
  const request = React.useMemo((): PivotRequest => ({ source, pivot, attempt }), [source, pivot, attempt]);
  const [remote, setRemote] = React.useState<{ readonly request: PivotRequest; readonly state: PivotModelState } | null>(null);
  React.useEffect((): (() => void) | undefined => {
    const { source: server, pivot: configuration } = request;
    if (server === undefined || configuration.values.length === 0) {
      return undefined;
    }
    const controller = new AbortController();
    /** Shows an answer, unless a newer request replaced this one. */
    const settle = (state: PivotModelState): void => {
      if (!controller.signal.aborted) {
        setRemote({ request, state });
      }
    };
    loadServerPivot(server, configuration, { signal: controller.signal, lookup: iso4217CurrencyMinorUnitLookup }).then(
      (loaded): void => {
        if (!loaded.ok) {
          settle({ status: "failed", issues: loaded.issues });
          return;
        }
        if (!controller.signal.aborted) {
          for (const warning of loaded.value.warnings) warnings.warn(gridWarning("invalid-option", "pivoting", warning.message));
        }
        settle({ status: "ready", result: loaded.value, serverTruncated: loaded.value.serverTruncated });
      },
      (reason: Error | string | null): void => settle({ status: "failed", issues: [reasonText(reason)] }),
    );
    return (): void => controller.abort();
  }, [request, warnings]);
  // A new collapse asks again, for the answers carry it, but the same groups come back: the pivot stays on screen, so
  // the toggle that was pressed keeps focus, until the new answer replaces it.
  const shown =
    remote !== null && (remote.request === request || (remote.state.status === "ready" && sameAnswers(remote.request, request)));
  const remoteState: PivotModelState = remote !== null && shown ? remote.state : { status: "loading" };

  const state: PivotModelState = !hasValues
    ? { status: "idle" }
    : local === null
      ? remoteState
      : { status: "ready", result: local, serverTruncated: null };
  return {
    state,
    dimensions: fields.dimensions,
    values: fields.values,
    retry: (): void => setAttempt((previous) => previous + 1),
  };
}
