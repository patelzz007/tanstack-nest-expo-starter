import type { DataGridFootRow } from "@repo/ui-native/components/data-grid";
import * as React from "react";
import { Text, View } from "react-native";

import { FooterGrid } from "./data-grid-footer";
import { type EmployeeFigures, formatUsd, type Summary } from "./data-grid-sample-records";

const LABEL_SPAN = 2;

/** An aggregate under its column: the average, and the range it sits in. */
function Aggregate({
  summary,
  format,
}: {
  readonly summary: Summary;
  readonly format: (value: number) => string;
}): React.JSX.Element {
  return (
    <View className="items-end">
      <Text className="text-label font-sans-semibold text-foreground tabular-nums">{format(summary.average)}</Text>
      <Text className="text-caption font-sans text-muted-foreground tabular-nums">{`${format(summary.min)} – ${format(summary.max)}`}</Text>
    </View>
  );
}

/** A count, rounded to a whole number. */
function wholeNumber(value: number): string {
  return String(Math.round(value));
}

/** Under Balance and Transactions, each column's average over the rows shown, and its range, as the API worked them out. */
export function aggregateFooter(figures: EmployeeFigures): readonly DataGridFootRow[] {
  const balances = figures.balance;
  const { transactions } = figures;
  return [
    {
      key: "aggregate",
      cells: [
        { key: "label", span: LABEL_SPAN, content: "Average (range)" },
        { key: "balance", content: <Aggregate summary={balances} format={formatUsd} />, align: "end" },
        { key: "transactions", content: <Aggregate summary={transactions} format={wholeNumber} />, align: "end" },
      ],
    },
  ];
}

// Under Balance and Transactions, each column's average over its lowest-to-highest range.
export function DataGrid26Example(): React.JSX.Element {
  return <FooterGrid title="Per-column aggregates" footer={aggregateFooter} />;
}
