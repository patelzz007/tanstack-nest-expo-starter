// The density feature (spec §5.12, Phase 2.1; Phase 0 answer 10: the middle density is `default`, no longer
// `comfortable`). A menu in the toolbar sets the `density` slice to compact, default or spacious; the renderer already
// sizes its cells from that slice, so this feature registers no TanStack part.

import { DataTableDensityMenu } from "@repo/ui/components/data-table/toolbar/data-table-density-menu";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { DEFAULT_DENSITY_LABELS, type DensityLabels } from "./density-labels";

/** How the density feature behaves. */
export interface DensityOptions {
  /** The names of the densities and the menu, for another language. */
  readonly labels?: Partial<DensityLabels>;
}

/** What the density feature tells the rest of the grid. */
export interface DensityConfig {
  readonly labels: DensityLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly density?: DensityConfig;
  }
}

/** A toolbar menu that makes rows compact, default or spacious. */
export function density(options: DensityOptions = {}): GridFeature {
  return localisedGridFeature(
    (pack): DensityLabels => ({ ...(pack?.density ?? DEFAULT_DENSITY_LABELS), ...options.labels }),
    (labels: DensityLabels): GridFeature => ({
      id: "density",
      requires: [],
      tableFeatures: {},
      config: { density: { labels } },
      slots: {
        toolbarEnd: (view) => <DataTableDensityMenu view={view} labels={labels} />,
      },
    }),
  );
}
