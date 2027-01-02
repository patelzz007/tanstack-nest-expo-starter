// The conditional styles of a DataTable's records: the rules compiled once against the table's columns, then each
// row's and cell's style resolved by the domain and turned into the design system's tone classes.

import {
  type CellScalar,
  compileConditionalRules,
  type CompiledConditionalRules,
  type ConditionalFormattingPorts,
  type ConditionContext,
  gridWarning,
  type GridWarnings,
  resolveCellStyle,
  resolveRowStyle,
} from "@repo/ui-kit-logic";
import { resolvedStyleClass } from "@repo/ui/components/data-table-cells/shared/cell-style";
import type { Column, ReactTable, Row, RowData } from "@tanstack/react-table";
import * as React from "react";

import type { GridTableFeatures } from "../../grid-feature";
import type { GridFeatureConfig } from "../../grid-types";
import { readCell } from "../analytics/cell-values";
import type { ConditionRow } from "./conditional-formatting";

/** The classes a record's row and cells take. */
export interface ConditionalStyles<TData extends RowData> {
  /** The classes of the whole row; undefined when no row rule matched or there are no rules. */
  readonly rowClass: (row: Row<GridTableFeatures, TData>) => string | undefined;
  /** The classes of one cell; undefined when the column has no cell rule. */
  readonly cellClass: (row: Row<GridTableFeatures, TData>, columnId: string) => string | undefined;
}

/** The rules, compiled, and what their conditions may call out to. */
interface CompiledStyles {
  readonly compiled: CompiledConditionalRules;
  readonly ports: ConditionalFormattingPorts<ConditionRow>;
}

/** The condition context of one record. */
function contextOf<TData extends RowData>(row: Row<GridTableFeatures, TData>): ConditionContext<ConditionRow> {
  const getValue = (columnId: string): CellScalar => readCell(row, columnId);
  return { row: { id: row.id, getValue }, rowId: row.id, getValue };
}

/** A class string, or undefined when it is empty. */
function nonEmpty(classes: string): string | undefined {
  return classes === "" ? undefined : classes;
}

/** The conditional styles of the table's records; rules are compiled once, on mount. */
export function useConditionalStyles<TData extends RowData>(
  table: ReactTable<GridTableFeatures, TData>,
  config: Partial<GridFeatureConfig>,
  warnings: GridWarnings,
): ConditionalStyles<TData> {
  const options = config.conditionalFormatting;
  const [styles] = React.useState((): CompiledStyles | null => {
    if (options === undefined) {
      return null;
    }
    const columnIds = new Set(table.getAllLeafColumns().map((column: Column<GridTableFeatures, TData>) => column.id));
    const compilation = compileConditionalRules(options.rules, {
      columnIds,
      predicateIds: new Set(options.predicates.keys()),
    });
    for (const warning of compilation.warnings) {
      warnings.warn(gridWarning("invalid-option", "conditionalFormatting", `${warning.message}; the rule is left out.`));
    }
    return { compiled: compilation.compiled, ports: { formula: options.formula, predicates: options.predicates } };
  });
  if (styles === null) {
    return { rowClass: (): undefined => undefined, cellClass: (): undefined => undefined };
  }
  const { compiled, ports } = styles;
  return {
    rowClass: (row) => nonEmpty(resolvedStyleClass(resolveRowStyle(compiled, contextOf(row), ports))),
    cellClass: (row, columnId) =>
      compiled.cellRulesByColumn.has(columnId)
        ? nonEmpty(resolvedStyleClass(resolveCellStyle(compiled, columnId, contextOf(row), ports)))
        : undefined,
  };
}
