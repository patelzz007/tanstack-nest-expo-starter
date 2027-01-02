// The engine's half of feature registration (ADR-0030, ADR-0032). A grid feature is the framework-free descriptor
// (`id`, `requires`) plus the TanStack Table features it registers, the TanStack options it sets, its typed
// configuration, the parts it adds to the rendered table, and an optional setup. Only the active features' TanStack
// parts are composed into the table's `features` object, so a grid with no optional feature registers none and
// TanStack's core stubs render it.

import type { GridCoreEvent, GridEventBus, GridFeatureDescriptor, GridWarnings } from "@repo/ui-kit-logic";
import { metaHelper, type TableFeatures } from "@tanstack/react-table";

import type { DataGridLabels } from "./grid-labels";
import type { GridSlots } from "./grid-slots";
import type { GridState } from "./grid-state";
import type {
  GridColumnDefaultsSlot,
  GridColumnMeta,
  GridColumnsTransform,
  GridFeatureConfig,
  GridNullOrder,
  GridTableFeatures,
  GridTableOptionsPart,
} from "./grid-types";

export type {
  GridColumnDef,
  GridColumnDefaults,
  GridColumnDefaultsSlot,
  GridColumnMeta,
  GridColumnsTransform,
  GridFeatureConfig,
  GridNullOrder,
  GridTableFeatures,
  GridTableOptionsPart,
} from "./grid-types";

/** What a feature's setup receives: the grid's event bus and its warnings. */
export interface GridFeatureContext {
  readonly events: GridEventBus<GridCoreEvent>;
  readonly warnings: GridWarnings;
}

/** A leaf column as the grid's first state can know it, before the table is built. */
export interface GridInitialColumn {
  readonly id: string;
  /** Its text header, or its id when the header is drawn by a function. */
  readonly label: string;
  /** Whether the column may be sorted (`enableSorting` is not `false`). */
  readonly sortable: boolean;
  /** Where its empty values sort, when the column says (`meta.nulls`). */
  readonly nulls: GridNullOrder | null;
}

/** What a feature may read to give the grid's first state: the state so far, the columns and the configuration. */
export interface GridInitialStateContext {
  /** The first state from the features' and the consumer's `initialState`. */
  readonly base: GridState;
  readonly columns: readonly GridInitialColumn[];
  readonly config: Partial<GridFeatureConfig>;
  readonly warnings: GridWarnings;
}

/** One grid feature: its descriptor, its TanStack parts, its configuration, its rendered parts and its setup. */
export interface GridFeature extends GridFeatureDescriptor {
  readonly tableFeatures: TableFeatures;
  readonly tableOptions?: GridTableOptionsPart;
  readonly config?: Partial<GridFeatureConfig>;
  readonly slots?: GridSlots;
  /** Defaults for every column, such as the sorting feature's comparator; built for the grid's row type. */
  readonly columnDefaults?: GridColumnDefaultsSlot;
  /** Changes the consumer's columns, in the order the features are listed. */
  readonly transformColumns?: GridColumnsTransform;
  readonly setup?: (context: GridFeatureContext) => (() => void) | undefined;
  /**
   * Where the feature's slices start unless the consumer's `initialState` says otherwise, such as the first cursor page
   * for infinite loading. Later features win over earlier ones.
   */
  readonly initialState?: Partial<GridState>;
  /**
   * Slices the feature reads from outside when the grid starts (the address bar), over every `initialState`, so the
   * first render (on the server too) already shows them. Called once, with the columns and the configuration.
   */
  readonly initialStateOf?: (context: GridInitialStateContext) => Partial<GridState>;
  /**
   * The feature built again with a language pack's words, for a grid under a `UiKitLabelsProvider`. Only its
   * configuration, slots and column transforms are taken from it: the TanStack parts, the setup and the starting state
   * stay the first build's, so a language change never rebuilds the table. Made by `localisedGridFeature`.
   */
  readonly localise?: (pack: DataGridLabels) => GridFeature;
}

/**
 * A feature whose words follow the language on screen. `build` makes the feature from its labels; `labelsOf` gives
 * them, from a pack's family (`null` when the grid has no provider, for the English defaults) with the consumer's own
 * `labels` option over it, so a consumer's word always wins. Whatever the feature must share between builds, such as
 * a store, is made outside `build`.
 */
export function localisedGridFeature<TLabels>(
  labelsOf: (pack: DataGridLabels | null) => TLabels,
  build: (labels: TLabels) => GridFeature,
): GridFeature {
  return { ...build(labelsOf(null)), localise: (pack: DataGridLabels): GridFeature => build(labelsOf(pack)) };
}

/** Each feature as built for `pack`, or as it is when the grid has no language pack or the feature has no words. */
export function localiseGridFeatures(features: readonly GridFeature[], pack: DataGridLabels | null): readonly GridFeature[] {
  if (pack === null) return features;
  return features.map((feature: GridFeature): GridFeature => feature.localise?.(pack) ?? feature);
}

/** The registries several features add to, merged by name so a later feature's functions join an earlier one's. */
const REGISTRIES = ["filterFns", "sortFns", "aggregationFns"] satisfies readonly (keyof TableFeatures)[];

/** The function registries of two parts, merged name by name; a registry neither part has stays absent. */
function registriesOf(all: TableFeatures, part: TableFeatures): TableFeatures {
  return Object.fromEntries(
    REGISTRIES.flatMap((name) => {
      const earlier = all[name];
      const later = part[name];
      return earlier === undefined && later === undefined ? [] : [[name, { ...earlier, ...later }]];
    }),
  );
}

/**
 * The TanStack `features` object of the given parts, with the grid's column metadata. The filter, sort and aggregation
 * function registries are merged by name, so the filtering and search features both keep theirs.
 */
export function composeGridTableFeatures(parts: readonly TableFeatures[]): GridTableFeatures {
  return parts.reduce<GridTableFeatures>(
    (all: GridTableFeatures, part: TableFeatures): GridTableFeatures => ({
      ...all,
      ...part,
      ...registriesOf(all, part),
      columnMeta: all.columnMeta,
    }),
    {
      columnMeta: metaHelper<GridColumnMeta>(),
    },
  );
}

/** The active features' TanStack options, later features over earlier ones. */
export function composeGridTableOptions(features: readonly GridFeature[]): GridTableOptionsPart {
  return features.reduce<GridTableOptionsPart>(
    (all: GridTableOptionsPart, feature: GridFeature): GridTableOptionsPart => ({ ...all, ...feature.tableOptions }),
    {},
  );
}

/** The active features' configuration: each built-in feature's key is set exactly when it is on. */
export function composeGridFeatureConfig(features: readonly GridFeature[]): Partial<GridFeatureConfig> {
  return features.reduce<Partial<GridFeatureConfig>>(
    (all: Partial<GridFeatureConfig>, feature: GridFeature): Partial<GridFeatureConfig> => ({ ...all, ...feature.config }),
    {},
  );
}

/** The active features' slots, in the order the features were listed. */
export function collectGridSlots(features: readonly GridFeature[]): readonly GridSlots[] {
  return features.flatMap((feature: GridFeature): readonly GridSlots[] => (feature.slots === undefined ? [] : [feature.slots]));
}

/** A key that changes exactly when the feature list does, so the grid remounts with a new `features` object. */
export function gridFeatureSignature(features: readonly GridFeatureDescriptor[]): string {
  return features.map((feature: GridFeatureDescriptor): string => feature.id).join("|");
}
