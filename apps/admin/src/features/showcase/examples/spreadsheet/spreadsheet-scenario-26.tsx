// Scenario 26, Project Budget (PRESETS.md): eight projects' budget, commitments, actual spend, estimate to complete and
// contingency, with the forecast, the remaining budget, the burn and the at-risk flag worked out by formula, and a
// total row. A decision column after the workbook's own (cover, adjust or hold) records what to do with a project at
// risk; it is last, so no formula's A1 reference moves.

import {
  PROJECT_BUDGET_DECISIONS,
  ProjectBudgetRowSchema,
  SHOWCASE_CURRENCY,
  type ProjectBudgetRow,
  type ShowcaseWorkbook,
} from "@repo/contracts/showcase";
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

import { useShowcaseSheetRows } from "@/features/showcase/application/showcase-sheet-rows";
import { useShowcaseWorkbookCommands, useShowcaseWorkbookSheet } from "@/features/showcase/application/showcase-workbook-sheet";
import { ScenarioKpiBand } from "@/features/showcase/examples/data-table/data-table-scenario-kit-16-30";
import {
  joinedRecords,
  recordColumns,
  sheetOf,
  workbookRecordId,
  workbookSheets,
  type WorkbookCellValue,
  type WorkbookColumnSpec,
  type WorkbookRecord,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-kit-19-28";
import {
  ScenarioWorkbookGate,
  SHEET_LOCALE,
  type LoadedScenarioWorkbook,
  type SheetRowReader,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-parts";

/** The dataset the sheet reads: its projects (with their saved decisions), workbook and key figures. */
const PROJECT_BUDGET_DATASET = "project-budget";
/** The records' sheet of the workbook. */
const BUDGET_SHEET = "budget";
/** The column that is a field of the dataset's projects, saved to them: each project's decision. */
const PROJECT_FIELDS: ReadonlySet<string> = new Set(["decision"]);
/** The total line, which takes no decision. */
const TOTAL_LINE = "total";

/** Amounts in ringgit. */
const MONEY: WorkbookColumnSpec["format"] = { type: "currency", currency: SHOWCASE_CURRENCY };

/** The decisions a project at risk may carry. */
export const PROJECT_DECISIONS: readonly string[] = PROJECT_BUDGET_DECISIONS;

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

/** Each project's saved decision (`null` for none), by project id. */
export function decisionsById(rows: readonly ProjectBudgetRow[]): ReadonlyMap<string, WorkbookCellValue> {
  return new Map(rows.map((row): [string, WorkbookCellValue] => [row.id, row.decision]));
}

/** A decision as the project saves it: one of the decisions in lower case, or none for an empty cell. */
export function decisionValue(_columnId: string, value: WorkbookCellValue): WorkbookCellValue {
  const decision = String(value ?? "")
    .trim()
    .toLowerCase();
  return decision === "" ? null : decision;
}

/** What the Spreadsheet is given beside the Budget rows the API serves: their columns, the decision last. */
export interface ProjectBudgetSheet {
  readonly columns: readonly SpreadsheetColumn<WorkbookRecord>[];
  readonly sheetName: string;
}

/** The budget workbook's Budget sheet, as the Spreadsheet's props. */
export function projectBudgetSheet(workbook: ShowcaseWorkbook): ProjectBudgetSheet {
  const budget = sheetOf(workbookSheets(workbook), BUDGET_SHEET);
  return { columns: [...recordColumns(budget, BUDGET_SPECS), DECISION_COLUMN], sheetName: budget.name };
}

/** A decision is cover, adjust or hold (or none); an amount is never negative. */
export function validateBudgetCell(input: SpreadsheetValidationInput): SpreadsheetValidationResult {
  if (input.columnId === "decision") {
    if (input.rowId === TOTAL_LINE) return { ok: false, message: "A decision is taken on a project; the total adds them up." };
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
    currency: SHOWCASE_CURRENCY,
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
 * and the project's forecast, remaining budget and risk flag follow, the row tinted as at risk. The workbook, the
 * key figures and the saved decisions come from the dataset, read once: the formulas name cells by position, so the
 * sheet keeps the workbook's row order.
 */
export function SpreadsheetScenario26Example(): React.JSX.Element {
  return (
    <ScenarioWorkbookGate datasetId={PROJECT_BUDGET_DATASET} label="project budget">
      {(scenario: LoadedScenarioWorkbook): React.JSX.Element => <Scenario26Sheet scenario={scenario} />}
    </ScenarioWorkbookGate>
  );
}

/** The scenario's sheet, over its dataset's workbook. */
function Scenario26Sheet({ scenario }: { readonly scenario: LoadedScenarioWorkbook }): React.JSX.Element {
  const { workbook, kpis, total } = scenario;
  const rows = useShowcaseSheetRows(PROJECT_BUDGET_DATASET, ProjectBudgetRowSchema, total);
  const sheet = React.useMemo((): ProjectBudgetSheet => projectBudgetSheet(workbook), [workbook]);
  const records = React.useMemo((): SheetRowReader<WorkbookRecord> => joinedRecords("decision", decisionsById(rows)), [rows]);
  const source = useShowcaseWorkbookSheet(PROJECT_BUDGET_DATASET, BUDGET_SHEET, records);
  const saves = useShowcaseWorkbookCommands(PROJECT_BUDGET_DATASET, BUDGET_SHEET, PROJECT_FIELDS, decisionValue);
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <ScenarioKpiBand kpis={kpis} label="Project budget key figures" />
      <p className="text-sm text-muted-foreground">
        Type a new estimate to complete: the forecast, remaining budget and risk recalculate. A project at risk takes a decision:
        cover, adjust or hold. The key figures are the saved budget&apos;s.
      </p>
      <Spreadsheet
        source={source}
        commandPort={saves}
        columns={sheet.columns}
        getRowId={workbookRecordId}
        sheetName={sheet.sheetName}
        features={FEATURES}
        locale={SHEET_LOCALE}
        height={420}
        aria-label="Project budget"
      />
    </div>
  );
}
