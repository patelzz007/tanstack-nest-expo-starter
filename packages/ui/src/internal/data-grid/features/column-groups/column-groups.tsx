// The column-groups feature (spec §5.4 "column grouping", "nested headers", "collapsible groups", Phase 4.1). TanStack
// builds the nested header rows from group definitions (`{ id, header, columns }`) without any feature; this one makes
// groups collapsible. Each group header with more than one column gets a toggle button, "Collapse Money" with
// `aria-expanded`, that writes the `collapsedColumnGroups` slice (controlled like any other); the engine then passes
// the columns through `collapseGridColumnGroups`, which keeps one leaf of each collapsed group so its header stays and
// can be expanded again. A group chooses that leaf with `meta.collapsedColumn` and opts out with
// `meta.collapsible: false`. Each change is announced.

import { DataTableGroupToggle } from "@repo/ui/components/data-table/columns/data-table-group-toggle";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { collapseGridColumnGroups } from "./column-groups-collapse";
import { type ColumnGroupsLabels, DEFAULT_COLUMN_GROUPS_LABELS } from "./column-groups-labels";

declare module "../../grid-types" {
  interface GridColumnMeta {
    /** For a group: the id of the leaf it keeps when collapsed; its first leaf by default. */
    readonly collapsedColumn?: string;
    /** For a group: `false` keeps it open, with no toggle. */
    readonly collapsible?: boolean;
  }
}

/** How the column-groups feature behaves. */
export interface ColumnGroupsOptions {
  readonly labels?: Partial<ColumnGroupsLabels>;
}

/** What the column-groups feature tells the rest of the grid. */
export interface ColumnGroupsConfig {
  readonly labels: ColumnGroupsLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly columnGroups?: ColumnGroupsConfig;
  }
}

/** Collapsible column groups: a toggle in each group's header, the collapsed groups kept in their own slice. */
export function columnGroups(options: ColumnGroupsOptions = {}): GridFeature {
  return localisedGridFeature(
    (pack): ColumnGroupsLabels => ({ ...(pack?.columnGroups ?? DEFAULT_COLUMN_GROUPS_LABELS), ...options.labels }),
    (labels: ColumnGroupsLabels): GridFeature => ({
      id: "columnGroups",
      requires: [],
      tableFeatures: {},
      config: { columnGroups: { labels } },
      transformColumns: collapseGridColumnGroups,
      slots: {
        headerEnd: (header, view) => {
          const { column } = header;
          if (header.subHeaders.length === 0 || column.columnDef.meta?.collapsible === false) return null;
          const collapsed = view.runtime.state.collapsedColumnGroups.includes(column.id);
          return collapsed || column.getLeafColumns().length > 1 ? (
            <DataTableGroupToggle header={header} view={view} labels={labels} collapsed={collapsed} />
          ) : null;
        },
      },
    }),
  );
}
