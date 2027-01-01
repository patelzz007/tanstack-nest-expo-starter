"use client";

// The import dialog's columns step (#51, spec §5.10 "preview, column mapping, type inference"): the file's first rows
// with each column's inferred type, then one choice per field of the column that fills it (the preview's suggestion
// first), and what to do when some rows are invalid. The import cannot start while a required field has no column;
// the field says why, next to its choice. Each choice is the kit's Select, never the browser's.

import {
  defaultValueText,
  type ImportField,
  type ImportMappingEntry,
  type MappingIssue,
  type ParsedRow,
} from "@repo/ui-kit-logic";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { Label } from "@repo/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@repo/ui/components/radio-group";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/components/table";
import type { ImportChoices, ImportFile } from "@repo/ui/internal/data-grid/features/importing/import-flow";
import type { ImportingLabels } from "@repo/ui/internal/data-grid/features/importing/importing-labels";
import type * as React from "react";

import { DataTableChoice, type DataTableChoiceOption } from "../choice/data-table-choice";

/** The rows of the file the columns step shows. */
export const IMPORT_SAMPLE_ROWS = 5;

/** The option value of "not imported"; a column's option value is its index. */
const NOT_IMPORTED = "none";

/** A column of the file (or none), as a choice. */
interface SourceOption extends DataTableChoiceOption {
  /** The column's index, or `null` for "not imported". */
  readonly source: number | null;
}

/** The props of `ImportMappingStep`. */
export interface ImportMappingStepProps {
  readonly id: string;
  readonly file: ImportFile;
  readonly choices: ImportChoices;
  readonly fields: readonly ImportField[];
  readonly issues: readonly MappingIssue[];
  readonly supportsAtomic: boolean;
  readonly labels: ImportingLabels;
  readonly onMapField: (fieldId: string, source: number | null) => void;
  readonly onModeChange: (mode: "atomic" | "partial") => void;
}

/** The choices of a field: not imported, then each column of the file. */
function sourceOptions(headers: readonly string[], notImported: string): readonly SourceOption[] {
  return [
    { value: NOT_IMPORTED, label: notImported, source: null },
    ...headers.map((header: string, index: number): SourceOption => ({ value: String(index), label: header, source: index })),
  ];
}

/** The sample of the file, its preview and the mapping and mode choices. */
export function ImportMappingStep(props: ImportMappingStepProps): React.JSX.Element {
  const { id, file, choices, fields, issues, supportsAtomic, labels, onMapField, onModeChange } = props;
  const { preview } = file;
  const sample = preview.sampleRows.slice(0, IMPORT_SAMPLE_ROWS);
  const sourceByField = new Map(
    choices.mapping.map((entry: ImportMappingEntry): [string, number | null] => [entry.fieldId, entry.source]),
  );
  const issueByField = new Map(issues.map((issue: MappingIssue): [string, string] => [issue.fieldId, issue.message]));
  const sources = sourceOptions(preview.headers, labels.notImported);

  return (
    <div className="grid gap-5">
      <p className="font-medium">{labels.previewTitle(file.name, preview.rowCount)}</p>
      {file.warnings.length === 0 ? null : (
        <Alert variant="warning">
          <AlertTitle>{labels.fileWarnings}</AlertTitle>
          <AlertDescription>
            <ul className="list-disc ps-4">
              {file.warnings.map((warning, index: number) => (
                <li key={`${warning.code}-${String(index)}`}>{warning.message}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <div className="max-h-56 overflow-auto rounded-md border">
        <Table>
          <TableCaption className="mt-2 mb-2">{labels.sampleCaption(sample.length, preview.rowCount)}</TableCaption>
          <TableHeader>
            <TableRow>
              {preview.headers.map((header: string, index: number) => (
                <TableHead key={`${header}-${String(index)}`} scope="col">
                  <span className="block">{header}</span>
                  <span className="block text-xs font-normal text-muted-foreground">{preview.inferredTypes.at(index)}</span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sample.map((row: ParsedRow) => (
              <TableRow key={row.sourceRow}>
                {row.cells.map((cell, index: number) => (
                  <TableCell key={index}>{defaultValueText(cell)}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <fieldset className="grid gap-3">
        <legend className="mb-1 font-medium">{labels.mappingTitle}</legend>
        <p className="text-muted-foreground">{labels.mappingDescription}</p>
        {fields.map((field: ImportField) => {
          const selectId = `${id}-field-${field.id}`;
          const issue = issueByField.get(field.id);
          const issueId = `${selectId}-issue`;
          return (
            <div key={field.id} className="grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:items-center">
              <Label htmlFor={selectId}>
                {field.label}
                {field.required === true ? (
                  <span className="text-xs font-normal text-muted-foreground">({labels.required})</span>
                ) : null}
              </Label>
              <div className="grid gap-1">
                <DataTableChoice<SourceOption>
                  id={selectId}
                  size="default"
                  className="w-full"
                  value={String(sourceByField.get(field.id) ?? NOT_IMPORTED)}
                  options={sources}
                  aria-invalid={issue === undefined ? undefined : true}
                  aria-describedby={issue === undefined ? undefined : issueId}
                  onPick={(option: SourceOption): void => onMapField(field.id, option.source)}
                />
                {issue === undefined ? null : (
                  <p id={issueId} className="text-xs text-destructive">
                    {issue}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </fieldset>

      <div className="grid gap-2">
        <p id={`${id}-mode`} className="font-medium">
          {labels.modeLabel}
        </p>
        <RadioGroup
          aria-labelledby={`${id}-mode`}
          value={choices.mode}
          onValueChange={(value): void => onModeChange(value === "partial" ? "partial" : "atomic")}
        >
          <div className="flex items-start gap-2">
            <RadioGroupItem
              id={`${id}-atomic`}
              value="atomic"
              disabled={!supportsAtomic}
              aria-describedby={`${id}-atomic-description`}
            />
            <div className="grid gap-0.5">
              <Label htmlFor={`${id}-atomic`}>{labels.atomic}</Label>
              <p id={`${id}-atomic-description`} className="text-xs text-muted-foreground">
                {supportsAtomic ? labels.atomicDescription : labels.atomicUnsupported}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <RadioGroupItem id={`${id}-partial`} value="partial" aria-describedby={`${id}-partial-description`} />
            <div className="grid gap-0.5">
              <Label htmlFor={`${id}-partial`}>{labels.partial}</Label>
              <p id={`${id}-partial-description`} className="text-xs text-muted-foreground">
                {labels.partialDescription}
              </p>
            </div>
          </div>
        </RadioGroup>
      </div>
    </div>
  );
}
