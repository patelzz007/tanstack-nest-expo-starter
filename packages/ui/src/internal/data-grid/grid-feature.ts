// The engine's half of feature registration (ADR-0030, ADR-0032). A grid feature is the framework-free descriptor
// (`id`, `requires`) plus the TanStack Table features it registers, its typed configuration and an optional setup. Only the active features'
// TanStack parts are composed into the table's `features` object, so a grid with no optional feature registers none
// and TanStack's core stubs render it.

import type { GridCoreEvent, GridEventBus, GridFeatureDescriptor, GridWarnings } from "@repo/ui-kit-logic";
import { metaHelper, type TableFeatures } from "@tanstack/react-table";

import type { GridFeatureConfig } from "./grid-types";

export type { GridFeatureConfig } from "./grid-types";

/** What every column may say about itself; features extend it as they arrive. */
export interface GridColumnMeta {
  /** The column's name in menus, exports and the accessible name of its header, when the header is not text. */
  readonly label?: string;
  /** Where the column's text sits; numbers sit at the end. */
  readonly align?: "start" | "center" | "end";
}

/** TanStack's feature set with the grid's column metadata. Every feature part is optional, as in TanStack. */
export interface GridTableFeatures extends TableFeatures {
  columnMeta: GridColumnMeta;
}

/** What a feature's setup receives: the grid's event bus and its warnings. */
export interface GridFeatureContext {
  readonly events: GridEventBus<GridCoreEvent>;
  readonly warnings: GridWarnings;
}

/** One grid feature: its descriptor, the TanStack features it registers, its configuration, and its setup. */
export interface GridFeature extends GridFeatureDescriptor {
  readonly tableFeatures: TableFeatures;
  /** What the feature tells the rest of the grid, under its own key of `GridFeatureConfig`. */
  readonly config?: Partial<GridFeatureConfig>;
  readonly setup?: (context: GridFeatureContext) => (() => void) | undefined;
}

/** The TanStack `features` object of the given parts, with the grid's column metadata. */
export function composeGridTableFeatures(parts: readonly TableFeatures[]): GridTableFeatures {
  return parts.reduce<GridTableFeatures>(
    (all: GridTableFeatures, part: TableFeatures): GridTableFeatures => ({ ...all, ...part, columnMeta: all.columnMeta }),
    {
      columnMeta: metaHelper<GridColumnMeta>(),
    },
  );
}

/** The active features' configuration: each built-in feature's key is set exactly when it is on. */
export function composeGridFeatureConfig(features: readonly GridFeature[]): Partial<GridFeatureConfig> {
  return features.reduce<Partial<GridFeatureConfig>>(
    (all: Partial<GridFeatureConfig>, feature: GridFeature): Partial<GridFeatureConfig> => ({ ...all, ...feature.config }),
    {},
  );
}

/** A key that changes exactly when the feature list does, so the grid remounts with a new `features` object. */
export function gridFeatureSignature(features: readonly GridFeatureDescriptor[]): string {
  return features.map((feature: GridFeatureDescriptor): string => feature.id).join("|");
}
