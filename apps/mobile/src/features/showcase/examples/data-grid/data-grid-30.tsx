import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import { MobileOrgNodeRowSchema } from "@repo/contracts/showcase/mobile";
import type { GridQueryPort } from "@repo/ui-kit-logic";
import { Badge } from "@repo/ui-native/components/badge";
import { DataGrid, DataGridContainer, DataGridTable } from "@repo/ui-native/components/data-grid";
import { DataGridPagination, DataGridRowExpand } from "@repo/ui-native/components/data-grid-parts";
import type { DataGridFeatures } from "@repo/ui-native/lib/data-grid";
import type { CellContext, ColumnDef, ExpandedState, Row } from "@tanstack/react-table";
import * as React from "react";
import { Text, View } from "react-native";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import { useServerGrid } from "./data-grid-sample";
import { ORG_DATASET, type OrgNode } from "./data-grid-sample-records";

const WIDTH = { name: 240, kind: 120, role: 150 } satisfies Record<string, number>;
const PAGE_SIZE = 4;
const PAGE_SIZES: readonly number[] = [4, 8, 16];
/** Points of indent per level of the tree. */
const INDENT = 16;
/** A branch holds at most this many children: a team's members, a department's teams. */
const BRANCH_SIZE = 50;
const KIND_LABELS: Readonly<Record<OrgNode["kind"], string>> = { department: "Department", team: "Team", member: "Member" };

function NameCell({ row }: CellContext<DataGridFeatures, OrgNode>): React.JSX.Element {
  const style = React.useMemo(() => ({ paddingLeft: row.depth * INDENT }), [row.depth]);
  return (
    <View style={style} className="flex-row items-center gap-1.5">
      {row.getCanExpand() ? <DataGridRowExpand row={row} /> : <View className="size-6" />}
      <Text
        numberOfLines={1}
        className={
          row.original.kind === "member"
            ? "text-label font-sans text-foreground"
            : "text-label font-sans-semibold text-foreground"
        }
      >
        {row.original.name}
      </Text>
    </View>
  );
}

const COLUMNS: ColumnDef<DataGridFeatures, OrgNode>[] = [
  { accessorKey: "name", header: "Name", cell: NameCell, size: WIDTH.name },
  {
    accessorKey: "kind",
    header: "Type",
    cell: ({ row }) => <Badge label={KIND_LABELS[row.original.kind]} variant="outline" size="sm" />,
    size: WIDTH.kind,
  },
  { id: "role", accessorFn: (node: OrgNode): string => node.role ?? "", header: "Role", size: WIDTH.role },
];

/** The departments: the nodes with no parent. */
const ROOTS: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "parentId", operator: "isEmpty" }],
};

/** The query for one node's children: the rows whose parent it is, in the server's order. */
export function branchQuery(parentId: string): GridQuery {
  return {
    sorting: [],
    filter: {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "parentId", operator: "eq", value: parentId }],
    },
    search: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize: BRANCH_SIZE },
    grouping: [],
  };
}

/** The ids of the open rows (none for "every row", which this tree never asks for: it opens a row at a time). */
export function openIds(expanded: ExpandedState): string[] {
  return expanded === true
    ? []
    : Object.entries(expanded)
        .filter(([, open]): boolean => open)
        .map(([id]): string => id);
}

/**
 * The children of each open node, read from the API the first time it opens (a branch is a query, not rows the phone
 * holds): the map grows as the reader opens nodes.
 */
function useBranches(source: GridQueryPort<OrgNode>, expanded: ExpandedState): ReadonlyMap<string, readonly OrgNode[]> {
  const [branches, setBranches] = React.useState<ReadonlyMap<string, readonly OrgNode[]>>(new Map());
  const wanted = openIds(expanded)
    .filter((id: string): boolean => !branches.has(id))
    .join(",");
  React.useEffect((): (() => void) => {
    const controller = new AbortController();
    for (const id of wanted === "" ? [] : wanted.split(",")) {
      source.load(branchQuery(id), { signal: controller.signal }).then(
        (result): void => {
          if (result.ok && !controller.signal.aborted) {
            setBranches((current) => new Map([...current, [id, result.value.rows]]));
          }
        },
        // A branch that could not be read stays closed under its chevron; opening it again asks again.
        (): void => undefined,
      );
    }
    return (): void => {
      controller.abort();
    };
  }, [source, wanted]);
  return branches;
}

/** Whether a node has children to open. */
function canExpand(row: Row<DataGridFeatures, OrgNode>): boolean {
  return row.original.children > 0;
}

/** A node's id. */
function nodeId(node: OrgNode): string {
  return node.id;
}

// Departments open into teams and teams into members, each branch read from the API as it opens; each page counts the
// departments only.
export function DataGrid30Example(): React.JSX.Element {
  const [expanded, setExpanded] = React.useState<ExpandedState>({});
  const source = useShowcaseDatasetSource(ORG_DATASET, MobileOrgNodeRowSchema);
  const branches = useBranches(source, expanded);
  const options = React.useMemo(
    () => ({
      getSubRows: (node: OrgNode): readonly OrgNode[] | undefined => branches.get(node.id),
      getRowCanExpand: canExpand,
      paginateExpandedRows: false,
      state: { expanded },
      onExpandedChange: setExpanded,
    }),
    [branches, expanded],
  );
  const grid = useServerGrid({ source, columns: COLUMNS, getRowId: nodeId, pageSize: PAGE_SIZE, filter: ROOTS, options });
  return (
    <DataGrid table={grid.table} recordCount={grid.recordCount} isLoading={grid.isLoading}>
      <View className="w-full gap-2.5">
        <DataGridContainer>
          <DataGridTable />
        </DataGridContainer>
        <DataGridPagination sizes={PAGE_SIZES} />
      </View>
    </DataGrid>
  );
}
