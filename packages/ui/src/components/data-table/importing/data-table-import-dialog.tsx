"use client";

// The import dialog (#51, spec §5.10, answer 49): a toolbar button opens it; the person picks a file, sees its rows and
// chooses which column fills each field, then imports. Every step says what is happening and has a way back: a read
// or a run shows its progress and can be cancelled, a file that cannot be read says why and asks for another, and a
// result names each row that was not imported, offers the problems as a download, and goes back to the columns or
// tries the save again. Closing the dialog stops any work in progress; it opens again on a fresh choice of file.

import type { ImportContentKind, ImportProgress, ImportResult } from "@repo/ui-kit-logic";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/dialog";
import { Label } from "@repo/ui/components/label";
import { Progress, ProgressLabel } from "@repo/ui/components/progress";
import { importMappingIssues, importPercent } from "@repo/ui/internal/data-grid/features/importing/import-flow";
import type { ImportingLabels } from "@repo/ui/internal/data-grid/features/importing/importing-labels";
import type { ImportingConfig } from "@repo/ui/internal/data-grid/features/importing/importing-options";
import { Upload } from "lucide-react";
import * as React from "react";

import { ImportMappingStep } from "./import-mapping-step";
import { ImportErrorList, ImportResultSummary } from "./import-result-step";
import { importErrorsOf, useImportFlow } from "./use-import-flow";

/** The file-name extensions each format is picked by. The bytes decide what a file is, not these. */
const FORMAT_EXTENSIONS: Readonly<Record<ImportContentKind, string>> = {
  text: ".csv,.tsv,.txt",
  xlsx: ".xlsx",
  json: ".json",
};

/** The props of `DataTableImportDialog`. */
export interface DataTableImportDialogProps<TRecord> {
  readonly config: ImportingConfig<TRecord>;
  /** Hears the result of every run and retry, such as to read the grid again and announce it. */
  readonly onFinished?: (result: ImportResult<TRecord>) => void;
}

/** A progress bar with what it measures, indeterminate until the total is known. */
function ImportProgressBar({
  progress,
  phase,
  labels,
}: {
  readonly progress: ImportProgress | null;
  /** What the bar measures before the first report. */
  readonly phase: ImportProgress["phase"];
  readonly labels: ImportingLabels;
}): React.JSX.Element {
  return (
    <Progress value={importPercent(progress)}>
      <ProgressLabel>{labels.progress(progress ?? { phase, done: 0, total: null })}</ProgressLabel>
    </Progress>
  );
}

/** The import button and its dialog. */
export function DataTableImportDialog<TRecord>({ config, onFinished }: DataTableImportDialogProps<TRecord>): React.JSX.Element {
  const { labels } = config;
  const id = React.useId();
  const [open, setOpen] = React.useState(false);
  const flow = useImportFlow(config, onFinished);
  const { state } = flow;
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const shownStep = React.useRef(state.step);
  // A step replaces the buttons that led to it, so focus moves to the new step rather than falling to the page.
  React.useEffect((): void => {
    if (shownStep.current === state.step) return;
    shownStep.current = state.step;
    bodyRef.current?.focus();
  }, [state.step]);
  const formats = config.formats.map((kind: ImportContentKind): string => labels.formatNames[kind]).join(", ");
  const accept = config.formats.map((kind: ImportContentKind): string => FORMAT_EXTENSIONS[kind]).join(",");

  /** Opens or closes the dialog; closing stops the work and forgets the file. */
  const onOpenChange = (next: boolean): void => {
    setOpen(next);
    if (!next) flow.restart();
  };

  let body: React.ReactNode;
  let actions: React.ReactNode = null;
  switch (state.step) {
    case "choose": {
      body = (
        <div className="grid gap-3">
          {state.error === null ? null : (
            <Alert variant="destructive">
              <AlertTitle>{labels.readFailed}</AlertTitle>
              <AlertDescription>{state.error.message}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-file`}>{labels.fileLabel}</Label>
            <input
              id={`${id}-file`}
              type="file"
              accept={accept}
              aria-describedby={`${id}-limits`}
              className="block w-full cursor-pointer rounded-md border border-input bg-transparent text-sm file:me-3 file:cursor-pointer file:border-0 file:border-e file:border-input file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden"
              onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
                const file = event.target.files?.item(0);
                if (file !== undefined && file !== null) flow.choose(file);
              }}
            />
            <p id={`${id}-limits`} className="text-xs text-muted-foreground">
              {labels.limits(formats, config.limits.maxRows)}
            </p>
          </div>
        </div>
      );
      break;
    }
    case "reading": {
      body = (
        <div className="grid gap-3" aria-live="polite">
          <p>{labels.reading(state.fileName)}</p>
          <ImportProgressBar progress={state.progress} phase="reading" labels={labels} />
        </div>
      );
      actions = (
        <Button variant="outline" onClick={flow.cancel}>
          {labels.cancel}
        </Button>
      );
      break;
    }
    case "map": {
      const { file, choices } = state;
      const issues = importMappingIssues(file, choices, config.fields);
      body = (
        <ImportMappingStep
          id={id}
          file={file}
          choices={choices}
          fields={config.fields}
          issues={issues}
          supportsAtomic={config.committer.supportsAtomic}
          labels={labels}
          onMapField={flow.mapField}
          onModeChange={flow.setMode}
        />
      );
      actions = (
        <>
          <Button variant="outline" onClick={flow.restart}>
            {labels.chooseAnother}
          </Button>
          <Button disabled={issues.length > 0} onClick={(): void => flow.run(file, choices)}>
            {labels.run(file.preview.rowCount)}
          </Button>
        </>
      );
      break;
    }
    case "running": {
      body = (
        <div className="grid gap-3" aria-live="polite">
          <p>{labels.running}</p>
          <ImportProgressBar progress={state.progress} phase="validating" labels={labels} />
        </div>
      );
      actions = (
        <Button variant="outline" onClick={flow.cancel}>
          {labels.cancel}
        </Button>
      );
      break;
    }
    case "result": {
      const { file, result } = state;
      const errors = importErrorsOf(result);
      const retry = result.kind === "failed" ? result.retry : null;
      body = (
        <div className="grid gap-4">
          <ImportResultSummary result={result} labels={labels} />
          {errors.length === 0 ? null : <ImportErrorList errors={errors} fields={config.fields} labels={labels} />}
        </div>
      );
      actions = (
        <>
          {errors.length === 0 ? null : (
            <Button variant="outline" onClick={(): void => flow.downloadReport(file, errors)}>
              {labels.downloadReport}
            </Button>
          )}
          {result.kind === "committed" ? (
            <>
              <Button variant="outline" onClick={flow.restart}>
                {labels.chooseAnother}
              </Button>
              <Button onClick={(): void => onOpenChange(false)}>{labels.done}</Button>
            </>
          ) : (
            <Button variant="outline" onClick={flow.backToMapping}>
              {labels.backToMapping}
            </Button>
          )}
          {retry === null ? null : <Button onClick={(): void => flow.retry(retry)}>{labels.retry}</Button>}
        </>
      );
      break;
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <Upload aria-hidden="true" />
        {labels.trigger}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl" data-slot="data-table-import-dialog">
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          {state.step === "choose" ? <DialogDescription>{labels.chooseDescription}</DialogDescription> : null}
        </DialogHeader>
        <div ref={bodyRef} tabIndex={-1} className="max-h-[60vh] overflow-y-auto outline-none focus-visible:outline-hidden">
          {body}
        </div>
        {actions === null ? null : <DialogFooter>{actions}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}
