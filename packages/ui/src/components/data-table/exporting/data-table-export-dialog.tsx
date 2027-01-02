"use client";

// The export dialog (spec §5.10): the person picks which rows (the page, the selection, or every matching row through
// the consumer's server export) and which columns (the shown ones, or every one they may see), and whether values go
// out as the table shows them or raw, then exports. A choice that cannot be made stays visible, disabled, with the
// reason beside it. While the file is written the dialog says so and offers Stop; a failure keeps every choice and
// offers to try again; what the export had to change is listed before the dialog closes.

import type { ColumnScope, ExportFormat, ExportOutcome, FileSink, TransferWarning } from "@repo/ui-kit-logic";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@repo/ui/components/dialog";
import { Label } from "@repo/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@repo/ui/components/radio-group";
import { Spinner } from "@repo/ui/components/spinner";
import { browserDownloadSink } from "@repo/ui/internal/data-grid/adapters/files/browser-files";
import {
  type DataTableExportSource,
  type DataTableServerExport,
  defaultExportRows,
  defaultExportValues,
  type ExportChoices,
  exportColumnCounts,
  type ExportRowsChoice,
  type ExportRowsOption,
  exportRowsOptions,
} from "@repo/ui/internal/data-grid/features/exporting/export-plan";
import type { ExportWriterLoaders } from "@repo/ui/internal/data-grid/features/exporting/export-writers";
import type { ExportingLabels } from "@repo/ui/internal/data-grid/features/exporting/exporting-labels";
import { runDataTableExport } from "@repo/ui/internal/data-grid/features/exporting/run-export";
import { DownloadIcon } from "lucide-react";
import * as React from "react";
import { z } from "zod";

/** Where an export is. */
type Phase =
  | { readonly kind: "choosing" }
  | { readonly kind: "working" }
  | { readonly kind: "failed"; readonly message: string }
  | { readonly kind: "cancelled" }
  | { readonly kind: "done"; readonly message: string; readonly warnings: readonly TransferWarning[] };

/** The props of `DataTableExportDialog`. */
export interface DataTableExportDialogProps<TRow> {
  /** The format chosen in the menu. */
  readonly format: ExportFormat;
  /** What the grid holds when the dialog opens. */
  readonly source: DataTableExportSource<TRow>;
  readonly serverExport: DataTableServerExport | undefined;
  /** The rows it opens on when nothing is selected and they are offered. */
  readonly defaultRows: ExportRowsChoice;
  readonly loaders: ExportWriterLoaders;
  /** Where finished files go; the browser's downloads when left out. */
  readonly sink: FileSink | undefined;
  readonly labels: ExportingLabels;
  /** Says a message through the grid's polite live region. */
  readonly announce: (message: string) => void;
  /** Closes the dialog. */
  readonly onClose: () => void;
}

const RowsSchema = z.enum(["current-page", "selected", "all-matching"]);
const ColumnsSchema = z.enum(["visible", "all-permitted"]);
const ValuesSchema = z.enum(["formatted", "raw"]);

/** One radio of a choice group. */
interface ChoiceItem {
  readonly value: string;
  readonly label: string;
  /** A hint under the label, or why the choice cannot be made. */
  readonly hint: string | null;
  readonly disabled: boolean;
}

/** The label of a choice of rows. */
function rowsLabel(option: ExportRowsOption, labels: ExportingLabels): string {
  switch (option.rows) {
    case "current-page":
      return labels.currentPage(option.count);
    case "selected":
      return labels.selected(option.count);
    case "all-matching":
      return labels.allMatching(option.count);
  }
}

/** Why a choice of rows cannot be made, in words, or `null`. */
function reasonOf(option: ExportRowsOption, labels: ExportingLabels): string | null {
  if (option.unavailable === "nothing-selected") return labels.nothingSelected;
  if (option.unavailable === "needs-server") return labels.selectedNeedsServer;
  return null;
}

/** What to say after an export finished. */
function phaseAfter(outcome: ExportOutcome, labels: ExportingLabels): Phase {
  if (outcome.ok) {
    return { kind: "done", message: labels.done(outcome.fileName, outcome.rowCount), warnings: outcome.warnings };
  }
  if (outcome.error.code === "cancelled") return { kind: "cancelled" };
  return { kind: "failed", message: outcome.error.message };
}

/** What the status line says in a phase: the work in progress, or that it was stopped. */
function statusOf(phase: Phase, labels: ExportingLabels): string {
  if (phase.kind === "working") return labels.working;
  if (phase.kind === "cancelled") return labels.cancelled;
  return "";
}

/**
 * A fieldset of radios named by its legend, each with its label and an optional hint or reason under it. A choice that
 * cannot be made stays in the list, disabled, so the person sees it exists and why it is off.
 */
function ChoiceGroup({
  id,
  legend,
  value,
  choices,
  disabled,
  onChoose,
}: {
  readonly id: string;
  readonly legend: string;
  readonly value: string;
  readonly choices: readonly ChoiceItem[];
  readonly disabled: boolean;
  readonly onChoose: (value: string) => void;
}): React.JSX.Element {
  const legendId = `${id}-legend`;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend id={legendId} className="mb-2 text-sm font-medium">
        {legend}
      </legend>
      <RadioGroup
        value={value}
        aria-labelledby={legendId}
        disabled={disabled}
        onValueChange={(next: string): void => onChoose(next)}
      >
        {choices.map((choice: ChoiceItem): React.JSX.Element => {
          const itemId = `${id}-${choice.value}`;
          const hintId = `${itemId}-hint`;
          return (
            <div key={choice.value} className="flex items-start gap-2">
              <RadioGroupItem
                id={itemId}
                value={choice.value}
                disabled={choice.disabled}
                aria-describedby={choice.hint === null ? undefined : hintId}
                className="mt-0.5"
              />
              <div className="flex flex-col gap-0.5">
                <Label htmlFor={itemId} className="font-normal">
                  {choice.label}
                </Label>
                {choice.hint === null ? null : (
                  <span id={hintId} className="text-xs text-muted-foreground">
                    {choice.hint}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </RadioGroup>
    </fieldset>
  );
}

/** The dialog of one export, open while it is mounted. Mount it per opening, so it starts from the grid as it is then. */
export function DataTableExportDialog<TRow>(props: DataTableExportDialogProps<TRow>): React.JSX.Element {
  const { format, source, serverExport, defaultRows, loaders, sink, labels, announce, onClose } = props;
  const id = React.useId();
  const rowsOptions = exportRowsOptions(source, serverExport !== undefined);
  const counts = exportColumnCounts(source.columns);
  const [rows, setRows] = React.useState<ExportRowsChoice>(() => defaultExportRows(rowsOptions, defaultRows));
  const [columns, setColumns] = React.useState<ColumnScope>("visible");
  const [values, setValues] = React.useState<ExportChoices["values"]>(() => defaultExportValues(format));
  const [phase, setPhase] = React.useState<Phase>({ kind: "choosing" });
  const controller = React.useRef<AbortController | null>(null);
  const working = phase.kind === "working";

  // An export still running when the dialog goes away is stopped, so nothing is saved after it closed.
  React.useEffect((): (() => void) => (): void => controller.current?.abort(), []);

  /** Writes the file with the current choices. */
  const start = (): void => {
    const next = new AbortController();
    controller.current = next;
    setPhase({ kind: "working" });
    void runDataTableExport({
      choices: { format, rows, columns, values },
      source,
      serverExport,
      loaders,
      sink: sink ?? browserDownloadSink(),
      signal: next.signal,
    }).then((outcome: ExportOutcome): void => {
      controller.current = null;
      const after = phaseAfter(outcome, labels);
      if (after.kind === "done" && after.warnings.length === 0) {
        announce(after.message);
        onClose();
        return;
      }
      setPhase(after);
    });
  };

  /** Stops the export in progress. */
  const stop = (): void => {
    controller.current?.abort();
  };

  return (
    // The dialog is open while mounted, so any change of its open state is a close (Escape, the corner button).
    <Dialog open onOpenChange={(): void => onClose()}>
      <DialogContent data-slot="data-table-export-dialog" closeLabel={labels.close}>
        <DialogHeader>
          <DialogTitle>{labels.title(format)}</DialogTitle>
          <DialogDescription>{labels.description}</DialogDescription>
        </DialogHeader>
        {phase.kind === "done" ? (
          <div className="flex flex-col gap-2">
            <p role="status">{phase.message}</p>
            <p className="text-muted-foreground">{labels.warnings}</p>
            <ul className="list-disc ps-5 text-muted-foreground">
              {phase.warnings.map((warning: TransferWarning, index: number): React.JSX.Element => (
                <li key={`${warning.code}-${String(index)}`}>{warning.message}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <ChoiceGroup
              id={`${id}-rows`}
              legend={labels.rows}
              value={rows}
              disabled={working}
              onChoose={(next: string): void =>
                setRows((current: ExportRowsChoice): ExportRowsChoice => RowsSchema.catch(current).parse(next))
              }
              choices={rowsOptions.map((option: ExportRowsOption): ChoiceItem => ({
                value: option.rows,
                label: rowsLabel(option, labels),
                hint: reasonOf(option, labels),
                disabled: option.unavailable !== null,
              }))}
            />
            {counts.visible === counts.all ? null : (
              <ChoiceGroup
                id={`${id}-columns`}
                legend={labels.columns}
                value={columns}
                disabled={working}
                onChoose={(next: string): void =>
                  setColumns((current: ColumnScope): ColumnScope => ColumnsSchema.catch(current).parse(next))
                }
                choices={[
                  { value: "visible", label: labels.visibleColumns(counts.visible), hint: null, disabled: false },
                  { value: "all-permitted", label: labels.allColumns(counts.all), hint: null, disabled: false },
                ]}
              />
            )}
            <ChoiceGroup
              id={`${id}-values`}
              legend={labels.values}
              value={values}
              disabled={working}
              onChoose={(next: string): void =>
                setValues((current: ExportChoices["values"]): ExportChoices["values"] => ValuesSchema.catch(current).parse(next))
              }
              choices={[
                { value: "formatted", label: labels.formatted, hint: labels.formattedHint, disabled: false },
                { value: "raw", label: labels.raw, hint: labels.rawHint, disabled: false },
              ]}
            />
            {phase.kind === "failed" ? (
              <Alert variant="destructive">
                <AlertTitle>{labels.failed}</AlertTitle>
                <AlertDescription>{phase.message}</AlertDescription>
              </Alert>
            ) : null}
            <p role="status" className="flex min-h-5 items-center gap-2 text-muted-foreground">
              {working ? <Spinner aria-hidden /> : null}
              {statusOf(phase, labels)}
            </p>
          </div>
        )}
        <DialogFooter>
          {phase.kind === "done" ? (
            <Button onClick={onClose}>{labels.close}</Button>
          ) : (
            <>
              <Button variant="outline" onClick={onClose}>
                {labels.cancel}
              </Button>
              {working ? (
                <Button variant="outline" onClick={stop}>
                  {labels.stop}
                </Button>
              ) : (
                <Button onClick={start}>
                  <DownloadIcon aria-hidden />
                  {phase.kind === "failed" ? labels.retry : labels.confirm}
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
