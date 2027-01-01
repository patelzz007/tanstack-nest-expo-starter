import type { ShowcaseDatasetMeta } from "@repo/contracts";
import { type EmployeeRow, EmployeeRowSchema } from "@repo/contracts/showcase";
import { Avatar, AvatarFallback } from "@repo/ui/components/avatar";
import { Badge } from "@repo/ui/components/badge";
import {
  DataTable,
  faceting,
  filtering,
  globalSearch,
  pagination,
  sorting,
  type DataTableColumnDef,
  type DataTableFeature,
  type FacetingOptions,
  type GridFilterOption,
  type GridState,
} from "@repo/ui/components/data-table";
import * as React from "react";

import {
  useShowcaseDatasetFacets,
  useShowcaseDatasetMeta,
  useShowcaseDatasetSource,
} from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";

/** One person in the directory: the API's `crm-employees` dataset. */
type Employee = EmployeeRow;

/** The API's dataset of the people. */
const EMPLOYEES_DATASET = "crm-employees";

/** How many words of a name give its initials. */
const INITIALS_WORDS = 2;

/** A person's initials for the avatar: first letter of the first two words. */
export function initialsOf(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, INITIALS_WORDS)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

const STATUS_BADGE: Readonly<
  Record<
    Employee["status"],
    { readonly label: string; readonly variant: "success-light" | "warning-light" | "destructive-light" }
  >
> = {
  active: { label: "Active", variant: "success-light" },
  "on-leave": { label: "On leave", variant: "warning-light" },
  offboarding: { label: "Offboarding", variant: "destructive-light" },
};

/** One filter option per value, in the order given. */
export function optionsFrom(values: readonly string[]): GridFilterOption[] {
  return values.map((value): GridFilterOption => ({ value, label: value }));
}

/** The values the API says a field takes (its `options`), none for a field it does not list. */
export function fieldOptions(meta: ShowcaseDatasetMeta, field: string): GridFilterOption[] {
  return optionsFrom(meta.fields.find(({ name }) => name === field)?.options ?? []);
}

/**
 * The API's search over every field (the name and the email among them), two multi-select filters whose options are
 * the values the API lists for the field and count the people they would show (following the other filter and the
 * search, counted by `facets`, the API), sorting and five people a page. Made once: the table reads its feature list
 * once.
 */
function featuresWith(meta: ShowcaseDatasetMeta, facets: FacetingOptions): readonly DataTableFeature[] {
  return [
    globalSearch(),
    faceting(facets),
    filtering({
      columns: {
        department: { kind: "multi-select", label: "Department", options: fieldOptions(meta, "department") },
        location: { kind: "multi-select", label: "Location", options: fieldOptions(meta, "location") },
      },
    }),
    sorting(),
    pagination({ pageSizes: [5, 10] }),
  ];
}

const FIRST_PAGE: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: 5 } };

/** A row's stable id. */
function getEmployeeId(employee: Employee): string {
  return employee.id;
}

const COLUMNS: readonly DataTableColumnDef<Employee>[] = [
  {
    // A stacked cell: name over email, beside the avatar. It sorts by the name; the API's search reads both.
    accessorKey: "name",
    header: "Person",
    size: 260,
    meta: { label: "Person" },
    cell: ({ row }): React.JSX.Element => (
      <div className="flex items-center gap-3">
        <Avatar size="sm">
          <AvatarFallback>{initialsOf(row.original.name)}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{row.original.name}</span>
          <span className="truncate text-xs text-muted-foreground">{row.original.email}</span>
        </div>
      </div>
    ),
  },
  {
    accessorKey: "title",
    header: "Role",
    size: 220,
    // A stacked cell: the role over its department.
    cell: ({ row }): React.JSX.Element => (
      <div className="flex min-w-0 flex-col">
        <span className="truncate">{row.original.title}</span>
        <span className="truncate text-xs text-muted-foreground">{row.original.department}</span>
      </div>
    ),
  },
  { accessorKey: "department", header: "Department", size: 140 },
  { accessorKey: "location", header: "Location", size: 140 },
  {
    accessorKey: "status",
    header: "Status",
    size: 130,
    cell: ({ row }): React.JSX.Element => {
      const badge = STATUS_BADGE[row.original.status];
      return <Badge variant={badge.variant}>{badge.label}</Badge>;
    },
  },
];

/**
 * Recipe: a CRM people directory. Stacked cells put a name over its email and a role over its department; the search
 * reads every column, and the multi-select filters narrow by department and location.
 */
export function DataTableRecipeCrmEmployees(): React.JSX.Element {
  const source = useShowcaseDatasetSource(EMPLOYEES_DATASET, EmployeeRowSchema);
  const facets = useShowcaseDatasetFacets(EMPLOYEES_DATASET);
  const meta = useShowcaseDatasetMeta(EMPLOYEES_DATASET);
  const features = React.useMemo((): readonly DataTableFeature[] => featuresWith(meta, { port: facets }), [meta, facets]);
  return (
    <DataTableFrame title="People" description="Everyone in the company, with their role, office and status.">
      <DataTable
        source={source}
        columns={COLUMNS}
        getRowId={getEmployeeId}
        aria-label="People"
        features={features}
        initialState={FIRST_PAGE}
      />
    </DataTableFrame>
  );
}
