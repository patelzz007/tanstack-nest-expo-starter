"use client";

// The grid engine (ADR-0030). It resolves the feature list once, warns about what it turned off, composes TanStack's
// `features` object from the active features only, builds the table, checks that row and column ids are unique, and
// runs the features' setup after mount and their cleanup on unmount. The `features` object must stay the same for a
// table's life, so a different feature list needs a new grid: `DataTable` remounts on `gridFeatureSignature`.

import {
  createGridEventBus,
  createGridIntrospection,
  createGridLifecycle,
  assertUniqueGridColumnIds,
  assertUniqueGridRowIds,
  type GridCoreEvent,
  type GridEventBus,
  type GridIntrospection,
  type GridLifecycle,
  type GridLifecycleFeature,
  type GridWarnings,
  resolveGridFeatures,
} from "@repo/ui-kit-logic";
import { type Column, type ColumnDef, type ReactTable, type Row, type RowData, useTable } from "@tanstack/react-table";
import * as React from "react";

import {
  composeGridFeatureConfig,
  composeGridTableFeatures,
  type GridFeature,
  type GridFeatureConfig,
  type GridTableFeatures,
} from "./grid-feature";

/** A column definition of the grid. */
export type GridColumnDef<TData extends RowData> = ColumnDef<GridTableFeatures, TData>;

/** The options of `useGrid`. */
export interface UseGridOptions<TData extends RowData> {
  readonly data: readonly TData[];
  readonly columns: readonly GridColumnDef<TData>[];
  /** The row's stable id. Rows are addressed by id, never by position; two rows with one id throw. */
  readonly getRowId: (row: TData, index: number) => string;
  /** The optional features, read once; a new list needs a new grid. */
  readonly features: readonly GridFeature[];
  readonly warnings: GridWarnings;
}

/** What a grid gives its parts and its consumer. */
export interface GridHandle<TData extends RowData> {
  readonly table: ReactTable<GridTableFeatures, TData>;
  readonly features: GridIntrospection;
  /** The active features' configuration, by feature id. */
  readonly config: Partial<GridFeatureConfig>;
  readonly events: GridEventBus<GridCoreEvent>;
}

/** The parts of a grid made once, on its first render. */
interface GridSetup {
  readonly tableFeatures: GridTableFeatures;
  readonly config: Partial<GridFeatureConfig>;
  readonly introspection: GridIntrospection;
  readonly events: GridEventBus<GridCoreEvent>;
  readonly lifecycle: GridLifecycle;
}

/** Resolves the features, reports what was turned off, and prepares their lifecycle. */
function createGridSetup(features: readonly GridFeature[], warnings: GridWarnings): GridSetup {
  const resolved = resolveGridFeatures(features);
  const events = createGridEventBus<GridCoreEvent>();
  for (const warning of resolved.warnings) warnings.warn(warning);
  const lifecycle = createGridLifecycle(
    resolved.active.map((feature: GridFeature): GridLifecycleFeature => ({
      id: feature.id,
      setup: (): (() => void) | undefined => {
        const cleanup = feature.setup?.({ events, warnings });
        events.emit({ type: "feature-setup", featureId: feature.id });
        return (): void => {
          cleanup?.();
          events.emit({ type: "feature-cleanup", featureId: feature.id });
        };
      },
    })),
    warnings,
  );
  return {
    tableFeatures: composeGridTableFeatures(resolved.active.map((feature: GridFeature) => feature.tableFeatures)),
    config: composeGridFeatureConfig(resolved.active),
    introspection: createGridIntrospection(resolved),
    events,
    lifecycle,
  };
}

/** The grid engine: a TanStack table with the active features only, its introspection and its events. */
export function useGrid<TData extends RowData>(options: UseGridOptions<TData>): GridHandle<TData> {
  const { data, columns, getRowId, features, warnings } = options;
  const [setup] = React.useState((): GridSetup => createGridSetup(features, warnings));

  const table = useTable<GridTableFeatures, TData>({
    features: setup.tableFeatures,
    data,
    columns,
    getRowId: (row: TData, index: number): string => getRowId(row, index),
  });

  assertUniqueGridColumnIds(table.getAllLeafColumns().map((column: Column<GridTableFeatures, TData>): string => column.id));
  assertUniqueGridRowIds(table.getCoreRowModel().rows.map((row: Row<GridTableFeatures, TData>): string => row.id));

  const { lifecycle } = setup;
  React.useEffect((): (() => void) => {
    lifecycle.mount();
    return (): void => lifecycle.unmount();
  }, [lifecycle]);

  return { table, features: setup.introspection, config: setup.config, events: setup.events };
}
