import {
  StaffDaySchema,
  StaffShiftSchema,
  StaffWeekRowSchema,
  type StaffDay,
  type StaffShift,
  type StaffWeekRow,
} from "@repo/contracts/showcase";
import type { ConditionalRuleInput, GridCellValue } from "@repo/ui-kit-logic";
import {
  clipboard,
  editing,
  fillHandle,
  formatting,
  history,
  rangeSelection,
  Spreadsheet,
  validation,
  type SpreadsheetCellValidator,
  type SpreadsheetColumn,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import type * as React from "react";

import {
  type ShowcaseValueCounts,
  useShowcaseDatasetCounts,
  useShowcaseDatasetSource,
} from "@/features/showcase/application/showcase-dataset-source";
import { useShowcaseSheetCommands } from "@/features/showcase/application/showcase-sheet-writes";

import { DataTableFrame } from "./data-table-frame";

export type Shift = StaffShift;
export type Day = StaffDay;

/** The week's days, in order: one column each. */
const DAYS: readonly Day[] = StaffDaySchema.options;

/** One person's week: a shift code per day. */
type StaffWeek = StaffWeekRow;

/** The API's rota: four people's week. */
export const ROTA_DATASET = "staff-rota";

/** Typed text as a shift code (`d`, `e`, `n` or `off`, any case), or `undefined` to refuse it. */
export function parseShift(raw: string): Shift | undefined {
  const shift = StaffShiftSchema.safeParse(raw.trim().toUpperCase());
  return shift.success ? shift.data : undefined;
}

/** A day's cell as the API saves it: the shift code, whatever case it was typed in; any other cell as it is. */
export function savedShift(columnId: string, value: GridCellValue): GridCellValue {
  const shift = columnId === "name" ? undefined : parseShift(String(value));
  return shift ?? value;
}

/** How many people work one kind of shift on one day, as the API counted the rota: none when it counted nobody. */
export function coverOf(counts: ShowcaseValueCounts, day: Day, shift: Shift): number {
  return counts.get(day)?.get(shift) ?? 0;
}

/** The validator the sheet asks before it takes an edit, a paste or a fill: a day takes D, E, N or OFF, nothing else. */
export const SHIFT_VALIDATOR: SpreadsheetCellValidator = {
  validate: ({ columnId, text }: SpreadsheetValidationInput): SpreadsheetValidationResult =>
    columnId === "name" || parseShift(text) !== undefined ? { ok: true } : { ok: false, message: "Type D, E, N or OFF" },
};

/** Each shift's tint, as conditional formatting: day blue, evening amber, night neutral, off muted. */
const SHIFT_TONES: readonly { readonly shift: Shift; readonly tone: "info" | "warning" | "neutral" | "muted" }[] = [
  { shift: "D", tone: "info" },
  { shift: "E", tone: "warning" },
  { shift: "N", tone: "neutral" },
  { shift: "OFF", tone: "muted" },
];

/** One rule per day and shift: the cell is tinted by the code it holds, whatever its case. */
const SHIFT_RULES: readonly ConditionalRuleInput[] = DAYS.flatMap((day) =>
  SHIFT_TONES.map(({ shift, tone }): ConditionalRuleInput => ({
    id: `${day}-${shift}`,
    columnId: day,
    condition: { kind: "text", operator: "equals", value: shift },
    style: { tone, surface: shift === "OFF" ? "text" : "soft" },
  })),
);

/** The person (pinned, read-only), then one text column per day. */
const COLUMNS: readonly SpreadsheetColumn<StaffWeek>[] = [
  { id: "name", header: "Person", accessor: (week) => week.name, type: "text", readOnly: true, pin: "start", width: 160 },
  ...DAYS.map((day): SpreadsheetColumn<StaffWeek> => ({
    id: day,
    header: day,
    accessor: (week) => week[day],
    type: "text",
    width: 72,
  })),
];

/** A row's stable id. */
function getStaffId(week: StaffWeek): string {
  return week.id;
}

/** Ranges, the clipboard, editing with the shift rule, undo, the fill handle and the tints. */
const FEATURES = [
  rangeSelection(),
  clipboard(),
  editing(),
  history(),
  fillHandle(),
  formatting({ rules: SHIFT_RULES }),
  validation({ validator: SHIFT_VALIDATOR }),
];

/**
 * Recipe: a schedule matrix, on `Spreadsheet`. Click a day and type D, E, N or OFF; anything else is refused, in the
 * sheet and on the API. Copy a day and paste it over others, or drag the fill handle, to repeat a pattern. Each change
 * is saved to the API as a change of its person's days, and the line under the grid is the API's count of who is on
 * each shift per day, read again after every save.
 */
export function DataTableRecipeScheduleMatrix(): React.JSX.Element {
  const counts = useShowcaseDatasetCounts(ROTA_DATASET, DAYS);
  return (
    <DataTableFrame title="Rota" description="Type D (day), E (evening), N (night) or OFF in a day.">
      <Spreadsheet
        source={useShowcaseDatasetSource(ROTA_DATASET, StaffWeekRowSchema)}
        commandPort={useShowcaseSheetCommands(ROTA_DATASET, savedShift)}
        columns={COLUMNS}
        getRowId={getStaffId}
        features={FEATURES}
        locale="en-MY"
        height={240}
        aria-label="Rota"
      />
      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Cover per day">
        {DAYS.map((day) => (
          <div key={day} className="flex gap-1">
            <dt className="font-medium text-foreground">{day}</dt>
            <dd className="tabular-nums">
              {coverOf(counts, day, "D")}D · {coverOf(counts, day, "E")}E · {coverOf(counts, day, "N")}N
            </dd>
          </div>
        ))}
      </dl>
    </DataTableFrame>
  );
}
