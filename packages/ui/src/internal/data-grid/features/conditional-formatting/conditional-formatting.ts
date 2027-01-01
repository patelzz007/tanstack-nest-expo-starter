// The conditional formatting feature (spec §5.6): the domain's rules (format/conditional-rule) on a DataTable's
// records. A rule names a column, a condition and a style token (a tone, its surface, a weight); the design system
// turns the token into its semantic tone classes, so a rule never carries a raw colour. Priority and conflicts are
// the domain's: lower priority wins each facet, `stopIfTrue` stops the rest. Two rules with one id throw (Phase 0
// answer 7); every other problem leaves that rule out with a warning.

import type { CellScalar, ConditionalRuleInput, FormulaConditionPort, RowPredicate } from "@repo/ui-kit-logic";

import type { GridFeature } from "../../grid-feature";
import { ANALYTICS_VIEW } from "../analytics/analytics-view-config";

/** The row a condition sees: its id and any column's value. The feature is not generic over the row type. */
export interface ConditionRow {
  readonly id: string;
  readonly getValue: (columnId: string) => CellScalar;
}

/** How the conditional formatting feature behaves. */
export interface ConditionalFormattingOptions {
  /** The rules, in any order: the domain orders them by priority. */
  readonly rules: readonly ConditionalRuleInput[];
  /** Typed predicates that `predicate` conditions name by id. */
  readonly predicates?: ReadonlyMap<string, RowPredicate<ConditionRow>>;
  /** The formula engine that `formula` conditions go through; without one, a formula never matches. */
  readonly formula?: FormulaConditionPort<ConditionRow>;
}

/** What the conditional formatting feature tells the rest of the grid. */
export interface ConditionalFormattingConfig {
  readonly rules: readonly ConditionalRuleInput[];
  readonly predicates: ReadonlyMap<string, RowPredicate<ConditionRow>>;
  readonly formula: FormulaConditionPort<ConditionRow> | undefined;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly conditionalFormatting?: ConditionalFormattingConfig;
  }
}

/** Styles records' cells and rows by rules, with the design system's tones. */
export function conditionalFormatting(options: ConditionalFormattingOptions): GridFeature {
  return {
    id: "conditionalFormatting",
    requires: [],
    tableFeatures: {},
    config: {
      analyticsView: ANALYTICS_VIEW,
      conditionalFormatting: {
        rules: options.rules,
        predicates: options.predicates ?? new Map(),
        formula: options.formula,
      },
    },
  };
}
