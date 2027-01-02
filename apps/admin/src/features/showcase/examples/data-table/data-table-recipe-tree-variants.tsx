import { type OrgUnitRow, OrgUnitRowSchema } from "@repo/contracts/showcase";
import {
  bulkActions,
  DataTable,
  expanding,
  rowSelection,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridBulkActionCommand,
  type GridColumnMeta,
  type GridCommandPort,
  type GridState,
} from "@repo/ui/components/data-table";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import { MessageSquare } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";
/**
 * One unit of the organisation: a department, a team in it, or a person in a team. The API's `org-units` dataset holds
 * the departments, each with its teams and their people under it.
 */
type OrgUnit = OrgUnitRow;

/** The API's dataset of the departments. */
const UNITS_DATASET = "org-units";
const DEPARTMENT_COUNT = 3;

/** Every department in one read (the table has no pager). */
const EVERY_DEPARTMENT: GridState["pagination"] = { kind: "offset", pageIndex: 0, pageSize: DEPARTMENT_COUNT };

/** A row's stable id. */
function getUnitId(unit: OrgUnit): string {
  return unit.id;
}

/** A unit's children: the teams of a department, the people of a team. */
function getUnitChildren(unit: OrgUnit): readonly OrgUnit[] | undefined {
  return unit.children;
}

const END_META: GridColumnMeta = { align: "end" };

const COLUMNS: readonly DataTableColumnDef<OrgUnit>[] = [
  { accessorKey: "name", header: "Name", size: 300 },
  { accessorKey: "kind", header: "Kind", size: 130 },
  { accessorKey: "headcount", header: "Headcount", size: 120, meta: END_META },
];

const variantSchema = z.enum(["outline", "compact", "selectable"]);
type TreeVariant = z.output<typeof variantSchema>;

/** A pretend messaging service: every message is sent. The table clears the ticks once it is. */
const MESSAGE_PORT: GridCommandPort<GridBulkActionCommand> = {
  execute: async (command) => ({ kind: "applied", commandId: command.commandId }),
};

/** What each variant switches on: the tree's features, and where its state starts (open branches, row height). */
interface VariantSetup {
  readonly label: string;
  readonly features: readonly DataTableFeature[];
  readonly initialState: Partial<GridState>;
}

export const TREE_VARIANTS: Readonly<Record<TreeVariant, VariantSetup>> = {
  outline: {
    label: "Outline",
    features: [expanding()],
    initialState: { expanded: true, density: "spacious", pagination: EVERY_DEPARTMENT },
  },
  compact: {
    label: "Compact",
    features: [expanding()],
    initialState: { expanded: {}, density: "compact", pagination: EVERY_DEPARTMENT },
  },
  // Ticks on every row, and a bar with a bulk action once some are ticked.
  selectable: {
    label: "Selectable",
    features: [
      expanding(),
      rowSelection({ rowLabel: (row): string => row.getValue<string>("name") }),
      bulkActions({ port: MESSAGE_PORT, actions: [{ id: "message", label: "Message", icon: <MessageSquare /> }] }),
    ],
    initialState: { expanded: true, density: "default", pagination: EVERY_DEPARTMENT },
  },
};

/**
 * Recipe: three looks for one tree, read from the API (each department arrives with the units under it). Outline opens every branch with roomy rows, Compact starts closed with tight
 * rows, and Selectable adds checkboxes and a bulk action. Each variant is only a different feature list and starting
 * state; the `key` gives each its own table, so expansion starts fresh when switching.
 */
export function DataTableRecipeTreeVariants(): React.JSX.Element {
  const [variant, setVariant] = React.useState<TreeVariant>("outline");
  const handleVariantChange = React.useCallback((values: string[]): void => {
    const next = variantSchema.safeParse(values.at(0));
    if (next.success) {
      setVariant(next.data);
    }
  }, []);

  const source = useShowcaseDatasetSource(UNITS_DATASET, OrgUnitRowSchema);
  const setup = TREE_VARIANTS[variant];
  return (
    <DataTableFrame
      title="Organisation"
      description="Departments, their teams and the people in them."
      actions={
        <ToggleGroup variant="outline" size="sm" value={[variant]} onValueChange={handleVariantChange} aria-label="Tree variant">
          {variantSchema.options.map((option) => (
            <ToggleGroupItem key={option} value={option}>
              {TREE_VARIANTS[option].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      }
    >
      <DataTable
        key={variant}
        source={source}
        columns={COLUMNS}
        getRowId={getUnitId}
        getSubRows={getUnitChildren}
        aria-label="Organisation"
        features={setup.features}
        initialState={setup.initialState}
      />
    </DataTableFrame>
  );
}
