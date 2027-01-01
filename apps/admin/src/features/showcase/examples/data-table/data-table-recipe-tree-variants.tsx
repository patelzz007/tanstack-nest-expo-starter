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

import { DataTableFrame } from "./data-table-frame";
/** One unit of the organisation: a department, a team in it, or a person in a team. */
interface OrgUnit {
  readonly id: string;
  readonly name: string;
  readonly kind: "Department" | "Team" | "Person";
  readonly headcount: number;
  readonly children?: OrgUnit[];
}

function person(id: string, name: string): OrgUnit {
  return { id, name, kind: "Person", headcount: 1 };
}

function team(id: string, name: string, people: OrgUnit[]): OrgUnit {
  return { id, name, kind: "Team", headcount: people.length, children: people };
}

function department(id: string, name: string, teams: OrgUnit[]): OrgUnit {
  return { id, name, kind: "Department", headcount: teams.reduce((sum, unit) => sum + unit.headcount, 0), children: teams };
}

export const ORGANISATION: readonly OrgUnit[] = [
  department("eng", "Engineering", [
    team("eng-platform", "Platform", [person("p-1", "Aisha Rahman"), person("p-2", "Divya Nair"), person("p-3", "Grace Lim")]),
    team("eng-mobile", "Mobile", [person("p-4", "Hiro Tanaka"), person("p-5", "Leila Ahmadi")]),
  ]),
  department("sales", "Sales", [team("sales-apac", "APAC", [person("p-6", "Ben Ortega"), person("p-7", "Farid Hassan")])]),
  department("support", "Support", [team("support-tier1", "Tier 1", [person("p-8", "Elena Petrova")])]),
];

/** A row's stable id. */
function getUnitId(unit: OrgUnit): string {
  return unit.id;
}

/** A unit's children: the teams of a department, the people of a team. */
function getUnitChildren(unit: OrgUnit): OrgUnit[] | undefined {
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
    initialState: { expanded: true, density: "spacious" },
  },
  compact: {
    label: "Compact",
    features: [expanding()],
    initialState: { expanded: {}, density: "compact" },
  },
  // Ticks on every row, and a bar with a bulk action once some are ticked.
  selectable: {
    label: "Selectable",
    features: [
      expanding(),
      rowSelection({ rowLabel: (row): string => row.getValue<string>("name") }),
      bulkActions({ port: MESSAGE_PORT, actions: [{ id: "message", label: "Message", icon: <MessageSquare /> }] }),
    ],
    initialState: { expanded: true, density: "default" },
  },
};

/**
 * Recipe: three looks for one tree. Outline opens every branch with roomy rows, Compact starts closed with tight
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
        data={ORGANISATION}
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
