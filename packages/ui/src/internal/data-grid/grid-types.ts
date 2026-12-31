// The data grid's shared types, with no imports of the engine's modules, so every module can use them without a cycle.

/**
 * The configuration each built-in feature carries, by feature id. A feature module adds its own key by declaration
 * merging (`declare module`), so this file never lists the features. The engine merges the active features' parts;
 * a key is present exactly when its feature is on.
 */
export interface GridFeatureConfig {
  /** A marker that keeps the interface non-empty; no feature sets it. */
  readonly __grid?: true;
}
