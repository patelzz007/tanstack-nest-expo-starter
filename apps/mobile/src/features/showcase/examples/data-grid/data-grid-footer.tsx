// The footer examples' grid: the first employees of the API's twelve in a card, with whatever footer rows the example
// makes from the rows on screen.

import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui-native/components/card";
import { DataGrid, DataGridTable, type DataGridFootRow } from "@repo/ui-native/components/data-grid";
import { DataGridColumnHeader } from "@repo/ui-native/components/data-grid-parts";
import type { DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import * as React from "react";
import { Text } from "react-native";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import { EmployeeBalanceCell, EmployeeCell, EmployeeStatusCell, useServerGrid, type EmployeeColumns } from "./data-grid-sample";
import { EMPLOYEE_ROWS, EMPLOYEES_12_DATASET, employeeId, type Employee } from "./data-grid-sample-records";

const WIDTH = { person: 200, status: 110, balance: 130, transactions: 120 } satisfies Record<string, number>;
/** Six people: enough to sum, short enough to show the footer without scrolling. */
const SHOWN = 6;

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

/** The grid in its card: the page of employees, and the footer rows `footer` makes from the rows shown. */
export function FooterGrid({
  title,
  footer,
}: {
  readonly title: string;
  readonly footer: (rows: readonly Employee[]) => readonly DataGridFootRow[];
}): React.JSX.Element {
  const source = useShowcaseDatasetSource(EMPLOYEES_12_DATASET, EMPLOYEE_ROWS);
  const grid = useServerGrid({ source, columns: FOOTER_COLUMNS, getRowId: employeeId, pageSize: SHOWN });
  const rows = grid.page.rows;
  const footRows = React.useMemo((): readonly DataGridFootRow[] => footer(rows), [footer, rows]);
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
