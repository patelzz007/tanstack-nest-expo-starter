import type { DataGridFootRow } from "@repo/ui-native/components/data-grid";
import * as React from "react";

import { FooterGrid } from "./data-grid-footer";
import { formatUsd, summarize, type Employee } from "./data-grid-sample-records";

/** The label spans the columns before the balance. */
const LABEL_SPAN = 2;

/** One row under the grid: the sum of the balances on screen. */
export function totalFooter(rows: readonly Employee[]): readonly DataGridFootRow[] {
  const total = summarize(rows.map((employee: Employee): number => employee.balance)).sum;
  return [
    {
      key: "total",
      cells: [
        { key: "label", span: LABEL_SPAN, content: "Total balance" },
        { key: "sum", content: formatUsd(total), align: "end" },
        { key: "rest", content: null },
      ],
    },
  ];
}

// One footer row that sums every balance on screen, its label spanning the columns to the left.
export function DataGrid24Example(): React.JSX.Element {
  return <FooterGrid title="Employee balances" footer={totalFooter} />;
}
