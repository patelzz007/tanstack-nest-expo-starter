// Feature registration, the framework-free half (ADR-0032). A grid lists the features it wants; this resolves the list
// once, when the grid is created. A repeated feature keeps its first entry, and a feature whose dependency is not in
// the list is turned off, then so is every feature that needed it. Both warn and never throw (answer 30), so a wrong
// list renders a smaller grid instead of no grid.

import { gridWarning, type GridWarning } from "../types/grid-warning";

/** What the registry needs to know of a feature: its id and the ids of the features it needs. */
export interface GridFeatureDescriptor {
  readonly id: string;
  readonly requires: readonly string[];
}

/** A feature the registry turned off, and why. `missing` lists the dependencies that were not active. */
export interface GridDisabledFeature {
  readonly id: string;
  readonly reason: "repeated" | "missing-dependency";
  readonly missing: readonly string[];
}

/** The outcome of resolving a feature list: the active features in the order given, and what was turned off. */
export interface ResolvedGridFeatures<TFeature extends GridFeatureDescriptor> {
  readonly active: readonly TFeature[];
  readonly disabled: readonly GridDisabledFeature[];
  readonly warnings: readonly GridWarning[];
}

/** The dependencies of `feature` that are not in `active`. */
function missingOf(feature: GridFeatureDescriptor, active: ReadonlySet<string>): readonly string[] {
  return feature.requires.filter((dependency: string): boolean => !active.has(dependency));
}

/** Resolves a feature list: repeated features and features with a missing dependency are turned off, with a warning. */
export function resolveGridFeatures<TFeature extends GridFeatureDescriptor>(
  features: readonly TFeature[],
): ResolvedGridFeatures<TFeature> {
  const seen = new Set<string>();
  const disabled: GridDisabledFeature[] = [];
  const warnings: GridWarning[] = [];
  let active = features.filter((feature: TFeature): boolean => {
    if (!seen.has(feature.id)) {
      seen.add(feature.id);
      return true;
    }
    disabled.push({ id: feature.id, reason: "repeated", missing: [] });
    warnings.push(
      gridWarning("feature-repeated", feature.id, `The "${feature.id}" feature is listed more than once; the first is used.`),
    );
    return false;
  });

  // Turning one feature off can strand another, so repeat until a pass turns nothing off.
  let changed = true;
  while (changed) {
    const ids = new Set(active.map((feature: TFeature): string => feature.id));
    const kept = active.filter((feature: TFeature): boolean => {
      const missing = missingOf(feature, ids);
      if (missing.length === 0) return true;
      disabled.push({ id: feature.id, reason: "missing-dependency", missing });
      const needs = missing.map((dependency: string): string => `"${dependency}"`).join(", ");
      warnings.push(
        gridWarning(
          "feature-missing-dependency",
          feature.id,
          `The "${feature.id}" feature needs ${needs}, which is not in the list, so "${feature.id}" is off.`,
        ),
      );
      return false;
    });
    changed = kept.length !== active.length;
    active = kept;
  }

  return { active, disabled, warnings };
}

/** What a grid can be asked about its features. */
export interface GridIntrospection {
  /** Whether the feature is active. */
  has(id: string): boolean;
  /** The active features' ids, in the order given. */
  list(): readonly string[];
  /** The features that were turned off, and why. */
  disabled(): readonly GridDisabledFeature[];
}

/** Introspection over a resolved feature list. */
export function createGridIntrospection<TFeature extends GridFeatureDescriptor>(
  resolved: ResolvedGridFeatures<TFeature>,
): GridIntrospection {
  const ids = resolved.active.map((feature: TFeature): string => feature.id);
  const active = new Set(ids);
  return {
    has: (id: string): boolean => active.has(id),
    list: (): readonly string[] => ids,
    disabled: (): readonly GridDisabledFeature[] => resolved.disabled,
  };
}
