// The density feature's copy, in English by default; a grid passes its own through `density({ labels })`.

import type { GridDensity } from "../../grid-state";

/** The copy of the density feature. */
export interface DensityLabels {
  /** The menu button's text and the menu's name. */
  readonly trigger: string;
  /** Each density's name. */
  readonly names: Readonly<Record<GridDensity, string>>;
  /** The announcement after the density changes. */
  readonly changed: (name: string) => string;
}

/** The English copy. */
export const DEFAULT_DENSITY_LABELS: DensityLabels = {
  trigger: "Density",
  names: { compact: "Compact", default: "Default", spacious: "Spacious" },
  changed: (name: string): string => `Row density set to ${name}`,
};
