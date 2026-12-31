"use client";

// ============================================
// data-table-cells/text/text-cell.tsx — text with truncation, highlighting and copy
// ============================================

import { Button } from "@repo/ui/components/button";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { useCopyToClipboard } from "@repo/ui/hooks/use-copy-to-clipboard";
import { cn } from "cn";
import { Check, Copy } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_ICON_CLASS, CELL_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";

/** The longest search term highlighted; a longer one is not looked for (a bound on the work per cell). */
const MAX_HIGHLIGHT_LENGTH = 200;

/** How a text cell shows its value. */
export interface TextCellConfig<TRow> {
  /** Cut the text to one line with an ellipsis, the whole text in the title. Default true. */
  readonly truncate?: boolean | undefined;
  /** A term to mark wherever it appears (case-insensitive), such as the table's search. */
  readonly highlight?: string | undefined;
  /** The term for each row; wins over `highlight`. */
  readonly highlightFor?: ((row: TRow) => string) | undefined;
  /** Show a button that copies the text. */
  readonly copyable?: boolean | undefined;
}

/** One run of the text: plain, or a match of the highlighted term. */
interface TextRun {
  readonly text: string;
  readonly match: boolean;
  readonly start: number;
}

/** `text` split into runs around each case-insensitive occurrence of `term`. */
export function highlightRuns(text: string, term: string): readonly TextRun[] {
  const needle = term.trim().toLocaleLowerCase();
  if (needle === "" || needle.length > MAX_HIGHLIGHT_LENGTH) {
    return [{ text, match: false, start: 0 }];
  }
  const haystack = text.toLocaleLowerCase();
  // Lower-casing can change a string's length (U+0130 becomes two code units); positions would no longer line up.
  if (haystack.length !== text.length) {
    return [{ text, match: false, start: 0 }];
  }
  const runs: TextRun[] = [];
  let from = 0;
  let found = haystack.indexOf(needle, from);
  while (found !== -1) {
    if (found > from) {
      runs.push({ text: text.slice(from, found), match: false, start: from });
    }
    runs.push({ text: text.slice(found, found + needle.length), match: true, start: found });
    from = found + needle.length;
    found = haystack.indexOf(needle, from);
  }
  if (from < text.length) {
    runs.push({ text: text.slice(from), match: false, start: from });
  }
  return runs;
}

/** Text (spec §5.9 "Text: truncation, highlighting, copy"). Strings show as they are; other values are invalid. */
export function TextCell<TRow>({
  row,
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, TextCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const { isCopied, copyToClipboard } = useCopyToClipboard();
  const textClass = CELL_TEXT_CLASS[format.density];
  if (value === null || value === undefined) {
    return <CellPlaceholder reason="empty" className={cn(textClass, className)} />;
  }
  const parsed = z.string().safeParse(value);
  if (!parsed.success) {
    return <CellPlaceholder reason="invalid" className={cn(textClass, className)} />;
  }
  const text = parsed.data;
  const truncate = config.truncate ?? true;
  const term = config.highlightFor === undefined ? (config.highlight ?? "") : config.highlightFor(row);
  return (
    <span data-slot="cell-text" className={cn("inline-flex max-w-full min-w-0 items-center gap-1", textClass, className)}>
      <span className={cn("min-w-0", truncate && "truncate")} title={truncate ? text : undefined}>
        {highlightRuns(text, term).map((run) =>
          run.match ? (
            <mark key={run.start} className="rounded-xs bg-warning-soft text-foreground">
              {run.text}
            </mark>
          ) : (
            <React.Fragment key={run.start}>{run.text}</React.Fragment>
          ),
        )}
      </span>
      {config.copyable === true && text !== "" ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={labels.copy(text)}
          onClick={(): void => {
            copyToClipboard(text);
          }}
        >
          {isCopied ? (
            <Check className={CELL_ICON_CLASS[format.density]} aria-hidden="true" />
          ) : (
            <Copy className={CELL_ICON_CLASS[format.density]} aria-hidden="true" />
          )}
        </Button>
      ) : null}
      {config.copyable === true ? (
        <span className="sr-only" aria-live="polite">
          {isCopied ? labels.copied : ""}
        </span>
      ) : null}
    </span>
  );
}
