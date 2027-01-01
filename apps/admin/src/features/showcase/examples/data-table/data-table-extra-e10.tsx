// Extra scenario E10, Compliance tracker (PRESETS.md): controls in deadline order, the nearest first, each with the
// share of its evidence collected, a link to the evidence folder and an "Overdue" flag once its deadline has passed
// unfinished. A row's menu asks the owner for the missing evidence or marks the control reviewed today, and each row
// opens to its evidence. "Overdue (n)" narrows the list to the overdue controls in one press, and the filter builder
// takes rules over the framework, status, owner and the overdue flag.

import {
  gridApplied,
  gridRejected,
  type GridCommandPort,
  type GridCommandResult,
  type GridQuickFilter,
  type GridRowActionCommand,
} from "@repo/ui-kit-logic";
import {
  analyticsCell,
  DataTable,
  detailPanel,
  filterBuilder,
  mobileCards,
  quickFilters,
  recordsPreset,
  type DataTableColumnDef,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import {
  cellRenderer,
  DateCell,
  LinkCell,
  ProgressCell,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { CalendarCheckIcon, MailIcon } from "lucide-react";
import * as React from "react";

import { complianceTrackerDataset, SAMPLE_AS_OF_MS, type ComplianceControl } from "@/features/showcase/sample-data/data-grid";

import { createScenarioStore, rowLookup, useScenarioStore, type ScenarioStore, ExtraScenario } from "./data-table-extra-shared";

/** The tracker: the controls, and the ones whose owner has been asked for the missing evidence. */
export interface ComplianceState {
  readonly controls: readonly ComplianceControl[];
  readonly requested: ReadonlySet<string>;
}

/** Whether a control's owner can still be asked for evidence: it is not complete and has not been asked already. */
export function canRequestEvidence(state: ComplianceState, control: ComplianceControl): boolean {
  return control.status !== "complete" && !state.requested.has(control.id);
}

/** The tracker after a row action, and the grid's answer. A refused action leaves the tracker as it was. */
export function executeComplianceAction(
  state: ComplianceState,
  command: GridRowActionCommand,
): { readonly state: ComplianceState; readonly result: GridCommandResult } {
  const control = state.controls.find((candidate): boolean => candidate.id === command.rowId);
  if (control === undefined) {
    return { state, result: gridRejected(command.commandId, "The control is no longer tracked.") };
  }
  if (command.actionId === "request-evidence") {
    if (!canRequestEvidence(state, control)) {
      return { state, result: gridRejected(command.commandId, "Its evidence is complete or already requested.") };
    }
    return {
      state: { ...state, requested: new Set([...state.requested, control.id]) },
      result: gridApplied(command.commandId),
    };
  }
  if (command.actionId === "mark-reviewed") {
    const controls = state.controls.map((candidate): ComplianceControl =>
      candidate.id === control.id ? { ...candidate, lastReviewedAt: SAMPLE_AS_OF_MS } : candidate,
    );
    return { state: { ...state, controls }, result: gridApplied(command.commandId) };
  }
  return { state, result: gridRejected(command.commandId, "The tracker has no such action.") };
}

/** The statuses, with their words and tones. */
export const COMPLIANCE_STATUSES: readonly StatusCellOption[] = [
  { value: "not-started", label: "Not started", tone: "muted" },
  { value: "in-progress", label: "In progress", tone: "info" },
  { value: "complete", label: "Complete", tone: "success" },
];

/** The evidence bar's tone: complete is good news, overdue is bad, the rest are under way. */
export function evidenceTone(control: ComplianceControl): "success" | "danger" | "info" {
  if (control.status === "complete") {
    return "success";
  }
  return control.overdue ? "danger" : "info";
}

/** How much of a control's evidence is in, in words. */
export function evidenceText(control: ComplianceControl): string {
  return `${String(control.evidenceCount)} of ${String(control.evidenceRequired)} ${control.evidenceRequired === 1 ? "document" : "documents"}`;
}

const PROGRESS = { max: 100, format: { maximumFractionDigits: 0 } };

const COLUMNS: readonly DataTableColumnDef<ComplianceControl>[] = [
  { accessorKey: "id", header: "Control" },
  { accessorKey: "control", header: "Title", size: 240 },
  {
    accessorKey: "framework",
    header: "Framework",
    cell: analyticsCell(cellRenderer<ComplianceControl, "badge">("badge", { variant: "outline" })),
  },
  { accessorKey: "owner", header: "Owner", cell: analyticsCell(cellRenderer<ComplianceControl, "avatar">("avatar", {})) },
  {
    accessorKey: "status",
    header: "Status",
    cell: analyticsCell(cellRenderer<ComplianceControl, "status">("status", { options: COMPLIANCE_STATUSES })),
  },
  {
    accessorKey: "deadline",
    header: "Deadline",
    cell: analyticsCell(cellRenderer<ComplianceControl, "date">("date", { dateOnly: true })),
  },
  {
    accessorKey: "overdue",
    header: "Overdue",
    cell: analyticsCell(cellRenderer<ComplianceControl, "check">("check", { goodAnswer: "no", labels: { yes: "Overdue" } })),
  },
  {
    accessorKey: "evidenceProgress",
    header: "Evidence (%)",
    cell: analyticsCell(
      cellRenderer<ComplianceControl, "progress">("progress", {
        ...PROGRESS,
        toneFor: (control): "success" | "danger" | "info" => evidenceTone(control),
      }),
    ),
  },
  {
    accessorKey: "evidenceUrl",
    header: "Evidence folder",
    enableSorting: false,
    cell: analyticsCell(
      cellRenderer<ComplianceControl, "link">("link", {
        hrefFor: (control): string => control.evidenceUrl,
        labelFor: (control): string => `Evidence for ${control.id}`,
        newTab: true,
      }),
    ),
  },
  {
    accessorKey: "lastReviewedAt",
    header: "Last reviewed",
    cell: analyticsCell(cellRenderer<ComplianceControl, "date">("date", { mode: "relative" })),
  },
];

/** One line of a control's evidence: a label and its value. */
function Detail({ label, children }: { readonly label: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

/** A control's evidence, as its row's panel shows it. */
export function ComplianceEvidence({
  control,
  requested,
}: {
  readonly control: ComplianceControl;
  readonly requested: boolean;
}): React.JSX.Element {
  return (
    <dl className="grid grid-cols-2 gap-4 p-2 sm:grid-cols-4">
      <Detail label="Evidence collected">{evidenceText(control)}</Detail>
      <Detail label="Progress">
        <ProgressCell row={control} value={control.evidenceProgress} config={{ ...PROGRESS, tone: evidenceTone(control) }} />
      </Detail>
      <Detail label="Evidence folder">
        <LinkCell
          row={control}
          value={control.evidenceUrl}
          config={{ hrefFor: (row: ComplianceControl): string => row.evidenceUrl, newTab: true }}
        />
      </Detail>
      <Detail label="Last reviewed">
        <DateCell row={control} value={control.lastReviewedAt} config={{ style: "dateTime" }} />
      </Detail>
      <Detail label="Evidence request">{requested ? "Sent to the owner" : "Not sent"}</Detail>
    </dl>
  );
}

/** A row's panel: the control's evidence, or nothing for a row the tracker no longer holds. */
export function compliancePanel(state: ComplianceState, control: ComplianceControl | undefined): React.ReactNode {
  return control === undefined ? null : <ComplianceEvidence control={control} requested={state.requested.has(control.id)} />;
}

/** The frameworks the controls answer to. */
const FRAMEWORKS: readonly { readonly value: string; readonly label: string }[] = [
  "ISO 27001",
  "PDPA 2010",
  "SOC 2",
  "PCI DSS",
].map((value): { value: string; label: string } => ({ value, label: value }));

/**
 * The "Overdue" quick filter, its count in its name. A control's deadline and status never change here, so the count
 * is the same for as long as the tracker is open.
 */
export function overdueQuickFilter(controls: readonly ComplianceControl[]): GridQuickFilter {
  const count = controls.filter((control): boolean => control.overdue).length;
  return {
    id: "overdue",
    label: `Overdue (${String(count)})`,
    node: { kind: "condition", field: "overdue", operator: "eq", value: true },
  };
}

/**
 * The table's features: the records preset with the two row actions, a panel per control, and the filter builder
 * with the overdue quick filter.
 */
function featuresFor(store: ScenarioStore<ComplianceState>): readonly DataTableFeature[] {
  const controlOf = rowLookup((control: ComplianceControl): string => control.id);
  const port: GridCommandPort<GridRowActionCommand> = {
    execute: (command): Promise<GridCommandResult> => {
      const outcome = executeComplianceAction(store.get(), command);
      store.set(outcome.state);
      return Promise.resolve(outcome.result);
    },
  };
  return [
    // The cards come first so the row menu's provider wraps them too; the preset's own cards sit outside it.
    mobileCards(),
    ...recordsPreset({
      mobileCards: false,
      rowSelection: false,
      filtering: {
        columns: {
          framework: {
            kind: "select",
            label: "Framework",
            options: FRAMEWORKS,
          },
          status: { kind: "select", label: "Status", options: COMPLIANCE_STATUSES },
        },
      },
      pagination: { pageSizes: [10, 25, 50] },
      rowActions: {
        port,
        actions: [
          {
            id: "request-evidence",
            label: "Request evidence",
            icon: <MailIcon />,
            disabled: (row): boolean => {
              const state = store.get();
              const control = controlOf(state.controls, row.id);
              return control === undefined || !canRequestEvidence(state, control);
            },
          },
          { id: "mark-reviewed", label: "Mark reviewed", icon: <CalendarCheckIcon /> },
        ],
      },
    }),
    filterBuilder({
      columns: {
        overdue: { kind: "boolean", label: "Overdue" },
        framework: { kind: "enum", options: FRAMEWORKS },
        status: { kind: "enum", options: COMPLIANCE_STATUSES },
        owner: { kind: "text" },
      },
    }),
    quickFilters({ quickFilters: [overdueQuickFilter(store.get().controls)] }),
    detailPanel({
      render: (row): React.ReactNode => {
        const state = store.get();
        return compliancePanel(state, controlOf(state.controls, row.id));
      },
    }),
  ];
}

/** Extra scenario E10: controls by nearest deadline, with their evidence, an overdue flag and two row actions. */
export function DataTableExtraE10Example(): React.JSX.Element {
  const [store] = React.useState((): ScenarioStore<ComplianceState> =>
    createScenarioStore<ComplianceState>({ controls: complianceTrackerDataset.rows().toArray(), requested: new Set() }),
  );
  const [features] = React.useState((): readonly DataTableFeature[] => featuresFor(store));
  const state = useScenarioStore(store);
  return (
    <ExtraScenario kpis={complianceTrackerDataset.kpis(state.controls)} kpiLabel="Key figures of the controls">
      <DataTable
        data={state.controls}
        columns={COLUMNS}
        getRowId={(control): string => control.id}
        aria-label="Compliance controls"
        initialState={{ sorting: [{ id: "deadline", desc: false }] }}
        features={features}
      />
    </ExtraScenario>
  );
}
