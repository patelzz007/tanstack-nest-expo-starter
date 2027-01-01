import { gridCellValue, type ConditionalRuleInput, type GridRecordModel } from "@repo/ui-kit-logic";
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
  type SpreadsheetTransactionEvent,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import * as React from "react";
import { z } from "zod";

import { DataTableFrame } from "./data-table-frame";
const shiftSchema = z.enum(["D", "E", "N", "OFF"]);
export type Shift = z.output<typeof shiftSchema>;

const daySchema = z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
export type Day = z.output<typeof daySchema>;

/** The week's days, in order: one column each. */
const DAYS: readonly Day[] = daySchema.options;

/** A week of shifts: one code for every day, so no day is ever missing. */
type WeekShifts = Readonly<Record<Day, Shift>>;

/** One person's week: a shift code per day. */
interface StaffWeek {
  readonly id: string;
  readonly name: string;
  readonly shifts: WeekShifts;
}

/** A week from its seven codes, Monday first. */
function weekOf(mon: Shift, tue: Shift, wed: Shift, thu: Shift, fri: Shift, sat: Shift, sun: Shift): WeekShifts {
  return { Mon: mon, Tue: tue, Wed: wed, Thu: thu, Fri: fri, Sat: sat, Sun: sun };
}

export const ROSTER: readonly StaffWeek[] = [
  { id: "s-1", name: "Aisha Rahman", shifts: weekOf("D", "D", "D", "OFF", "OFF", "D", "D") },
  { id: "s-2", name: "Ben Ortega", shifts: weekOf("E", "E", "OFF", "E", "E", "OFF", "N") },
  { id: "s-3", name: "Chen Wei", shifts: weekOf("N", "N", "N", "OFF", "OFF", "E", "E") },
  { id: "s-4", name: "Divya Nair", shifts: weekOf("OFF", "D", "D", "D", "D", "OFF", "OFF") },
];

/** Typed text as a shift code (`d`, `e`, `n` or `off`, any case), or `undefined` to refuse it. */
export function parseShift(raw: string): Shift | undefined {
  const shift = shiftSchema.safeParse(raw.trim().toUpperCase());
  return shift.success ? shift.data : undefined;
}

/** How many people work each kind of shift on one day, for the coverage line. */
export function coverageOn(roster: readonly StaffWeek[], day: Day): Readonly<Record<Shift, number>> {
  const counts: Record<Shift, number> = { D: 0, E: 0, N: 0, OFF: 0 };
  for (const week of roster) {
    counts[week.shifts[day]] += 1;
  }
  return counts;
}

/** The roster with the shifts the sheet's model holds now; a cell that is not a shift code keeps the old one. */
export function rosterFromModel(roster: readonly StaffWeek[], model: GridRecordModel): StaffWeek[] {
  return roster.map((week): StaffWeek => {
    const shifts: Record<Day, Shift> = { ...week.shifts };
    for (const day of DAYS) {
      const text = z.string().safeParse(gridCellValue(model, week.id, day));
      shifts[day] = (text.success ? parseShift(text.data) : undefined) ?? week.shifts[day];
    }
    return { ...week, shifts };
  });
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
    accessor: (week) => week.shifts[day],
    type: "text",
    width: 72,
  })),
];

/** A row's stable id. */
function getStaffId(week: StaffWeek): string {
  return week.id;
}

/** Ranges, the clipboard, editing with the shift rule, undo, the fill handle and the tints. Read once, at mount. */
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
 * Recipe: a schedule matrix, on `Spreadsheet`. Click a day and type D, E, N or OFF; anything else is refused. Copy a
 * day and paste it over others, or drag the fill handle, to repeat a pattern. The line under the grid counts who is
 * on each shift per day, recalculated from the sheet after every change.
 */
export function DataTableRecipeScheduleMatrix(): React.JSX.Element {
  const [roster, setRoster] = React.useState<readonly StaffWeek[]>(ROSTER);

  const handleTransaction = React.useCallback((event: SpreadsheetTransactionEvent): void => {
    setRoster(rosterFromModel(ROSTER, event.document.model));
  }, []);

  return (
    <DataTableFrame title="Rota" description="Type D (day), E (evening), N (night) or OFF in a day.">
      <Spreadsheet
        data={ROSTER}
        columns={COLUMNS}
        getRowId={getStaffId}
        features={FEATURES}
        onTransaction={handleTransaction}
        locale="en-MY"
        height={240}
        aria-label="Rota"
      />
      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Cover per day">
        {DAYS.map((day) => {
          const coverage = coverageOn(roster, day);
          return (
            <div key={day} className="flex gap-1">
              <dt className="font-medium text-foreground">{day}</dt>
              <dd className="tabular-nums">
                {coverage.D}D · {coverage.E}E · {coverage.N}N
              </dd>
            </div>
          );
        })}
      </dl>
    </DataTableFrame>
  );
}
