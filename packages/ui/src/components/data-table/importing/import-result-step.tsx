"use client";

// The import dialog's last step (#51, spec §5.10): what the run did, in a banner of its tone, and the rows it did not
// import with what was wrong with each. The first rows are listed; the rest are counted and go in the report.

import type { ImportField, ImportResult, RowError } from "@repo/ui-kit-logic";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import type { ImportingLabels } from "@repo/ui/internal/data-grid/features/importing/importing-labels";
import * as React from "react";

/** The row errors the dialog lists; the rest are in the report. */
export const IMPORT_LISTED_ERRORS = 20;

/** How many rows `errors` name: a row with two problems is one row not imported. */
function rowsOf(errors: readonly RowError[]): number {
  return new Set(errors.map((error: RowError): number => error.sourceRow)).size;
}

/** What a result says, in a banner of its tone. */
export function ImportResultSummary<TRecord>({
  result,
  labels,
}: {
  readonly result: ImportResult<TRecord>;
  readonly labels: ImportingLabels;
}): React.JSX.Element {
  switch (result.kind) {
    case "committed":
      return (
        <Alert variant={result.errors.length === 0 ? "success" : "warning"} role="status">
          <AlertTitle>{labels.committed(result.committed)}</AlertTitle>
          {result.errors.length === 0 ? null : <AlertDescription>{labels.skipped(rowsOf(result.errors))}</AlertDescription>}
        </Alert>
      );
    case "rejected":
      return (
        <Alert variant="destructive">
          <AlertTitle>{labels.rejected(rowsOf(result.errors))}</AlertTitle>
        </Alert>
      );
    case "failed":
      return (
        <Alert variant="destructive">
          <AlertTitle>{labels.failed}</AlertTitle>
          <AlertDescription>{result.message}</AlertDescription>
        </Alert>
      );
    case "cancelled":
      return (
        <Alert role="status">
          <AlertTitle>{labels.cancelled}</AlertTitle>
        </Alert>
      );
    case "invalid-mapping":
      return (
        <Alert variant="destructive">
          <AlertTitle>{labels.invalidMapping}</AlertTitle>
          <AlertDescription>{result.issues.map((issue) => issue.message).join(" ")}</AlertDescription>
        </Alert>
      );
    case "atomic-unsupported":
      return (
        <Alert variant="destructive">
          <AlertTitle>{labels.atomicUnsupported}</AlertTitle>
        </Alert>
      );
  }
}

/** The row errors of a result, each named by its field's label, the first few listed and the rest counted. */
export function ImportErrorList({
  errors,
  fields,
  labels,
}: {
  readonly errors: readonly RowError[];
  readonly fields: readonly ImportField[];
  readonly labels: ImportingLabels;
}): React.JSX.Element {
  const listed = errors.slice(0, IMPORT_LISTED_ERRORS);
  const fieldLabels = new Map(fields.map((field: ImportField): [string, string] => [field.id, field.label]));
  /** The label of the field a problem is in, or `null` when it is the whole row's. */
  const fieldOf = (fieldId: string | null): string | null => (fieldId === null ? null : (fieldLabels.get(fieldId) ?? fieldId));
  return (
    <div className="grid gap-2">
      <p className="font-medium">{labels.errorsTitle}</p>
      <ul className="max-h-48 list-disc overflow-auto ps-5 text-muted-foreground">
        {listed.map((error: RowError, index: number) => (
          <li key={`${String(error.sourceRow)}-${String(index)}`}>
            {labels.errorRow(error.sourceRow, fieldOf(error.fieldId), error.message)}
          </li>
        ))}
      </ul>
      {errors.length > listed.length ? (
        <p className="text-muted-foreground">{labels.moreErrors(errors.length - listed.length)}</p>
      ) : null}
    </div>
  );
}
