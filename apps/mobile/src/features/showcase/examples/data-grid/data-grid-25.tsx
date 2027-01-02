import type { DataGridFootRow } from "@repo/ui-native/components/data-grid";
import * as React from "react";

import { FooterGrid } from "./data-grid-footer";
import { type EmployeeFigures, formatUsd } from "./data-grid-sample-records";

const SPAN = 2;

/**
 * Two rows of statistics of the rows shown, as the API worked them out: the balances' range, then their average and
 * how many are active.
 */
export function statisticsFooter(figures: EmployeeFigures): readonly DataGridFootRow[] {
  const balances = figures.balance;
  const { active, count } = figures;
  return [
    {
      key: "range",
      cells: [
        { key: "low", span: SPAN, content: `Lowest ${formatUsd(balances.min)}` },
        { key: "high", span: SPAN, content: `Highest ${formatUsd(balances.max)}`, align: "end" },
      ],
    },
    {
      key: "averages",
      cells: [
        { key: "average", span: SPAN, content: `Average ${formatUsd(balances.average)}` },
        { key: "active", span: SPAN, content: `${String(active)} active of ${String(count)}`, align: "end" },
      ],
    },
  ];
}

// Two footer rows of statistics: the lowest and highest balance, then the average and how many are active.
export function DataGrid25Example(): React.JSX.Element {
  return <FooterGrid title="Balance statistics" footer={statisticsFooter} />;
}
