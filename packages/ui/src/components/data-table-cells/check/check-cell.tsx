"use client";

// ============================================
// data-table-cells/check/check-cell.tsx — a yes, no or not-applicable answer as an icon
// ============================================
// PRESETS.md's `check` renderer (ours): Yes / No / N/A. Each answer has its own shape (a check, a cross, a dash) and its
// own words, read by screen readers and optionally shown, so the tone is never the only signal. Which answer is good
// news is the column's choice: an "Offers a talent pass" column wants yes, an "Overdue" column wants no.

import type { CellTone } from "@repo/ui-kit-logic";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import { Check, Minus, X, type LucideIcon } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS, type CheckAnswer } from "../shared/cell-labels";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_ICON_CLASS, CELL_TEXT_CLASS, TONE_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";

export type { CheckAnswer } from "../shared/cell-labels";

/** The configuration of {@link CheckCell}. Every option has a default, so `{}` reads Yes / No / Not applicable. */
export interface CheckCellConfig {
  /** Which answer is good news: `yes` (the default), `no` (an "Overdue" flag), or `neutral` for no tone. */
  readonly goodAnswer?: "yes" | "no" | "neutral" | undefined;
  /** The column's own words for an answer, such as `{ yes: "Overdue" }`; the kit's words otherwise. */
  readonly labels?: Readonly<Partial<Record<CheckAnswer, string>>> | undefined;
  /** Whether the words are shown beside the icon. Default `false`: screen readers still read them. */
  readonly showLabel?: boolean | undefined;
}

/** A value a check cell reads: a boolean, or the stored answers `yes`, `no` and `na`. */
const CheckValueSchema = z.union([
  z.boolean().transform((flag): CheckAnswer => (flag ? "yes" : "no")),
  z.enum(["yes", "no"]),
  z.literal("na").transform((): CheckAnswer => "notApplicable"),
]);

/** Each answer's shape. */
const ANSWER_ICONS: Readonly<Record<CheckAnswer, LucideIcon>> = { yes: Check, no: X, notApplicable: Minus };

/** The tone of an answer, for each choice of good answer. */
const ANSWER_TONES: Readonly<Record<"yes" | "no" | "neutral", Readonly<Record<CheckAnswer, CellTone>>>> = {
  yes: { yes: "success", no: "danger", notApplicable: "muted" },
  no: { yes: "danger", no: "success", notApplicable: "muted" },
  neutral: { yes: "neutral", no: "neutral", notApplicable: "muted" },
};

/**
 * A check cell: a yes, a no or a not-applicable answer as a check, a cross or a dash in the tone the column's good
 * answer gives it, named in words. A missing value shows the empty placeholder; anything else the invalid one.
 */
export function CheckCell<TRow>({
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, CheckCellConfig>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const textClass = CELL_TEXT_CLASS[format.density];
  if (value === null || value === undefined) {
    return <CellPlaceholder reason="empty" className={cn(textClass, className)} />;
  }
  const parsed = CheckValueSchema.safeParse(value);
  if (!parsed.success) {
    return <CellPlaceholder reason="invalid" className={cn(textClass, className)} />;
  }
  const answer = parsed.data;
  const Icon = ANSWER_ICONS[answer];
  const tone = ANSWER_TONES[config.goodAnswer ?? "yes"][answer];
  const words = config.labels?.[answer] ?? labels.check(answer);
  return (
    <span
      data-slot="cell-check"
      data-answer={answer}
      className={cn("inline-flex items-center gap-1", textClass, TONE_TEXT_CLASS[tone], className)}
    >
      <Icon className={cn(CELL_ICON_CLASS[format.density], "shrink-0")} aria-hidden="true" />
      <span className={config.showLabel === true ? "text-foreground" : "sr-only"}>{words}</span>
    </span>
  );
}
