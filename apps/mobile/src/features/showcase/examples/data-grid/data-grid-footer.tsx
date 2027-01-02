// The footer examples' grid: six employees (`mobile-employees-6`) in a card, with whatever footer rows the example
// makes of their figures. The API works the figures out over the same six rows (#51: every total is the server's), so
// a change of a balance moves its footer too.

import type { GridMatch } from "@repo/contracts";
import { MobileEmployeeRowSchema } from "@repo/contracts/showcase/mobile";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui-native/components/card";
import { DataGrid, DataGridTable, type DataGridFootRow } from "@repo/ui-native/components/data-grid";
import { DataGridColumnHeader } from "@repo/ui-native/components/data-grid-parts";
import type { DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import * as React from "react";
import { Text } from "react-native";

import {
  type ShowcaseDatasetFigure,
  useShowcaseDatasetFigures,
  useShowcaseDatasetSource,
} from "../../application/showcase-datasets";
import { EmployeeBalanceCell, EmployeeCell, EmployeeStatusCell, useServerGrid, type EmployeeColumns } from "./data-grid-sample";
import { EMPLOYEES_6_DATASET, type EmployeeFigures, employeeId, summaryOf } from "./data-grid-sample-records";

const WIDTH = { person: 200, status: 110, balance: 130, transactions: 120 } satisfies Record<string, number>;
/** Six people: enough to sum, short enough to show the footer without scrolling; the dataset holds these six. */
const SHOWN = 6;

/** Each column's sum, range and average, and how many rows there are. */
const FIGURES: readonly ShowcaseDatasetFigure[] = [
  ...(["sum", "min", "max", "average"] satisfies ShowcaseDatasetFigure["aggregation"][]).flatMap(
    (aggregation): ShowcaseDatasetFigure[] => [
      { field: "balance", aggregation },
      { field: "transactions", aggregation },
    ],
  ),
  { field: "id", aggregation: "count" },
];

/** How many rows there are, of the active employees. */
const COUNT: readonly ShowcaseDatasetFigure[] = [{ field: "id", aggregation: "count" }];

/** The active employees. */
const ACTIVE: GridMatch = {
  filter: {
    kind: "group",
    combinator: "and",
    children: [{ kind: "condition", field: "status", operator: "eq", value: "Active" }],
  },
  search: "",
};

/** The footers' figures, worked out by the API over the six employees. */
function useEmployeeFigures(): EmployeeFigures {
  const all = useShowcaseDatasetFigures(EMPLOYEES_6_DATASET, FIGURES);
  const active = useShowcaseDatasetFigures(EMPLOYEES_6_DATASET, COUNT, ACTIVE);
  return React.useMemo(
    (): EmployeeFigures => ({
      balance: summaryOf(all, "balance"),
      transactions: summaryOf(all, "transactions"),
      count: all.get("id:count") ?? 0,
      active: active.get("id:count") ?? 0,
    }),
    [active, all],
  );
}

export const FOOTER_COLUMNS: EmployeeColumns = [
  {
    accessorKey: "name",
    header: ({ column }) => <DataGridColumnHeader column={column} />,
    cell: EmployeeCell,
    size: WIDTH.person,
    meta: { headerTitle: "Employee" },
  },
  { accessorKey: "status", header: "Status", cell: EmployeeStatusCell, size: WIDTH.status },
  {
    accessorKey: "balance",
    header: ({ column }) => <DataGridColumnHeader column={column} />,
    cell: EmployeeBalanceCell,
    size: WIDTH.balance,
    meta: { headerTitle: "Balance", align: "end" },
  },
  {
    accessorKey: "transactions",
    header: ({ column }) => <DataGridColumnHeader column={column} />,
    cell: ({ row }) => <Text className="text-label font-sans text-foreground tabular-nums">{row.original.transactions}</Text>,
    size: WIDTH.transactions,
    meta: { headerTitle: "Transactions", align: "end" },
  },
];

const LAYOUT: DataGridTableLayout = { footerBackground: true };

/** The grid in its card: the employees, and the footer rows `footer` makes of the API's figures of them. */
export function FooterGrid({
  title,
  footer,
}: {
  readonly title: string;
  readonly footer: (figures: EmployeeFigures) => readonly DataGridFootRow[];
}): React.JSX.Element {
  const source = useShowcaseDatasetSource(EMPLOYEES_6_DATASET, MobileEmployeeRowSchema);
  const grid = useServerGrid({ source, columns: FOOTER_COLUMNS, getRowId: employeeId, pageSize: SHOWN });
  const figures = useEmployeeFigures();
  const footRows = React.useMemo((): readonly DataGridFootRow[] => footer(figures), [footer, figures]);
  return (
    <DataGrid table={grid.table} recordCount={SHOWN} isLoading={grid.isLoading} tableLayout={LAYOUT}>
      <Card className="w-full">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          <DataGridTable footer={footRows} />
        </CardContent>
      </Card>
    </DataGrid>
  );
}
