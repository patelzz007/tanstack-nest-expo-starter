// Scenario 26, Project Budget (PRESETS.md): eight projects' budget, commitments, actual spend, estimate to complete and
// contingency, with the forecast, the remaining budget, the burn and the at-risk flag worked out by formula, and a
// total row. A decision column after the workbook's own (cover, adjust or hold) records what to do with a project at
// risk; it is last, so no formula's A1 reference moves.

import {
  formatting,
  Spreadsheet,
  spreadsheetPreset,
  validation,
  type SpreadsheetColumn,
  type SpreadsheetFeature,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import * as React from "react";

import { ScenarioKpiBand } from "@/features/showcase/examples/data-table/data-table-scenario-kit-16-30";
import {
  datasetWorkbook,
  recordColumns,
  sheetOf,
  workbookRecordId,
  workbookSheets,
  type WorkbookCellValue,
  type WorkbookColumnSpec,
  type WorkbookRecord,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-kit-19-28";
import { projectBudgetDataset, SAMPLE_CURRENCY, SAMPLE_LOCALE } from "@/features/showcase/sample-data/data-grid";

/** Amounts in ringgit. */
const MONEY: WorkbookColumnSpec["format"] = { type: "currency", currency: SAMPLE_CURRENCY };

/** The decisions a project at risk may carry. */
export const PROJECT_DECISIONS: readonly string[] = ["cover", "adjust", "hold"];

/** A money column: an amount, in ringgit, that people may type unless it is worked out. */
function money(header: string, readOnly = false): WorkbookColumnSpec {
  return { header, format: MONEY, width: 152, type: "number", readOnly };
}

/** How the Budget sheet's columns show; the worked-out ones take no input. */
const BUDGET_SPECS = new Map<string, WorkbookColumnSpec>([
  ["name", { header: "Project", width: 220, readOnly: true }],
  ["budget", money("Budget")],
  ["committed", money("Committed")],
  ["actual", money("Actual")],
  ["estimateToComplete", money("Estimate to complete")],
  ["contingency", money("Contingency")],
  ["forecast", money("Forecast", true)],
  ["remaining", money("Remaining", true)],
  ["burn", { header: "Burn", width: 96, readOnly: true, format: { type: "percentage", maximumFractionDigits: 1 } }],
  [
    "atRisk",
    {
      // The workbook's flag is a number (1 at risk, 0 not), so the total row counts the projects at risk. A number
      // pattern needs digits, so the header carries the words and the tone the state.
      header: "At risk (1 = yes)",
      width: 128,
      readOnly: true,
      format: { type: "numberPattern", pattern: "[danger]0;-0;[success]0" },
    },
  ],
]);

/** The decision column, after the workbook's columns: one of {@link PROJECT_DECISIONS}, or empty. */
const DECISION_COLUMN: SpreadsheetColumn<WorkbookRecord> = {
  id: "decision",
  header: "Decision",
  accessor: (record: WorkbookRecord): WorkbookCellValue => record.values.get("decision") ?? null,
  type: "text",
  width: 112,
};

/** Each project's saved decision, by project id. */
function decisionsById(): ReadonlyMap<string, string> {
  const decisions = new Map<string, string>();
  for (const row of projectBudgetDataset.rows().toArray()) {
    if (row.decision !== null) decisions.set(row.id, row.decision);
  }
  return decisions;
}

/** What the Spreadsheet is given: the Budget sheet's rows with their decisions, and its columns. */
export interface ProjectBudgetSheet {
  readonly records: readonly WorkbookRecord[];
  readonly columns: readonly SpreadsheetColumn<WorkbookRecord>[];
  readonly sheetName: string;
}

/** The budget workbook, as the Spreadsheet's props. */
export function projectBudgetSheet(): ProjectBudgetSheet {
  const budget = sheetOf(workbookSheets(datasetWorkbook(projectBudgetDataset)), "budget");
  const decisions = decisionsById();
  return {
    records: budget.records.map((record): WorkbookRecord => ({
      id: record.id,
      values: new Map([...record.values, ["decision", decisions.get(record.id) ?? null]]),
    })),
    columns: [...recordColumns(budget, BUDGET_SPECS), DECISION_COLUMN],
    sheetName: budget.name,
  };
}

/** A decision is cover, adjust or hold (or none); an amount is never negative. */
export function validateBudgetCell(input: SpreadsheetValidationInput): SpreadsheetValidationResult {
  if (input.columnId === "decision") {
    const decision = input.text.trim().toLowerCase();
    return decision === "" || PROJECT_DECISIONS.includes(decision)
      ? { ok: true }
      : { ok: false, message: "A decision is cover, adjust or hold." };
  }
  return Number(input.value) < 0 ? { ok: false, message: "An amount cannot be negative." } : { ok: true };
}

/** Every Spreadsheet feature, the decision and amount rules, and a project at risk tinted across its row. */
const FEATURES: readonly SpreadsheetFeature[] = [
  ...spreadsheetPreset().filter((feature): boolean => feature.id !== "formatting"),
  formatting({
    currency: "MYR",
    rules: [
      {
        id: "at-risk",
        scope: "row",
        columnId: "atRisk",
        condition: { kind: "threshold", operator: "eq", value: 1 },
        style: { tone: "danger", surface: "soft" },
      },
    ],
  }),
  validation({ validator: { validate: validateBudgetCell } }),
];

/**
 * The budget: the key figures, then the Budget sheet. Raise an estimate to complete past the budget and contingency,
 * and the project's forecast, remaining budget and risk flag follow, the row tinted as at risk.
 */
export function SpreadsheetScenario26Example(): React.JSX.Element {
  const [sheet] = React.useState(projectBudgetSheet);
  const kpis = React.useMemo(() => projectBudgetDataset.kpis(projectBudgetDataset.rows().toArray()), []);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Project budget key figures" />
      <p className="text-sm text-muted-foreground">
        Type a new estimate to complete: the forecast, remaining budget and risk recalculate. A project at risk takes a decision:
        cover, adjust or hold. The key figures are the saved budget&apos;s.
      </p>
      <Spreadsheet
        data={sheet.records}
        columns={sheet.columns}
        getRowId={workbookRecordId}
        sheetName={sheet.sheetName}
        features={FEATURES}
        locale={SAMPLE_LOCALE}
        height={420}
        aria-label="Project budget"
      />
    </div>
  );
}
