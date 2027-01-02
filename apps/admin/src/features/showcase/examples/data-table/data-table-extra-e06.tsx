// Extra scenario E6, Resource planning (PRESETS.md): people down the side, a heat cell for each of twelve weeks across,
// the person pinned at the start and their totals at the end while the weeks scroll (and window) between them. A week
// over the person's capacity is tinted as a danger, standing in for a conditional formatting rule, which the analytics
// view would need. Arrow keys move a focused cell. The people come from the API (`/showcase-datasets/resource-planning`,
// #51), a page at a time. Each person opens to their weeks as whole-hour fields, 0 to 80; an edit is kept on this page
// only (the API holds a person's weeks as one record, which a change cannot set) and the person's totals follow it.

import { RESOURCE_PLANNING_WEEKS, type ResourceRow, ResourceRowSchema } from "@repo/contracts/showcase";
import {
  analyticsCell,
  columnPinning,
  DataTable,
  detailPanel,
  keyboardNavigation,
  virtualization,
  type DataTableColumnDef,
  type GridQueryPort,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
  NumberFieldScrubArea,
} from "@repo/ui/components/number-field";
import * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { ExtraScenario, mappedSource, useExtraKpis } from "./data-table-extra-shared";

/** The dataset the plan reads: each person's twelve weeks. */
export const RESOURCES_DATASET = "resource-planning";

/** The hours typed on this page, by person and then by week. */
export type AllocationEdits = ReadonlyMap<string, ReadonlyMap<string, number>>;

/** The fewest and most hours a person may be booked for in one week. */
export const WEEKLY_HOURS_LIMITS = { min: 0, max: 80 };

/** What a person typed for a week, read: whole hours in range, or why it was refused. */
export type WeeklyHours = { readonly ok: true; readonly hours: number } | { readonly ok: false; readonly message: string };

/** An edit a person makes: the hours one person is booked for in one week. */
export interface ResourceAllocationEdit {
  readonly type: "resource.set-allocation";
  readonly resourceId: string;
  readonly week: string;
  readonly hours: number;
}

/** The hours `row` is booked for in `week`; a week it has no entry for is 0. */
export function allocationOf(row: ResourceRow, week: string): number {
  return new Map(Object.entries(row.allocation)).get(week) ?? 0;
}

/** A week's value from its field: whole hours from 0 to 80, or a message saying why not. */
export function readWeeklyHours(value: number | null): WeeklyHours {
  const { min, max } = WEEKLY_HOURS_LIMITS;
  if (value === null || !Number.isInteger(value) || value < min || value > max) {
    return { ok: false, message: `Enter whole hours from ${String(min)} to ${String(max)}.` };
  }
  return { ok: true, hours: value };
}

/** A person with their totals worked out again from their weeks. */
export function withAllocationTotals(row: ResourceRow): ResourceRow {
  const hours = RESOURCE_PLANNING_WEEKS.map((week): number => allocationOf(row, week));
  const allocatedHours = hours.reduce((sum, value): number => sum + value, 0);
  return {
    ...row,
    allocatedHours,
    utilisation: Math.round((allocatedHours / row.totalCapacityHours) * 1000) / 10,
    overAllocatedWeeks: hours.filter((value): boolean => value > row.capacityHours).length,
  };
}

/** The edits after one more: the person's week holds its new hours, every other week and person as they were. */
export function applyResourceAllocationEdit(edits: AllocationEdits, edit: ResourceAllocationEdit): AllocationEdits {
  const weeks = new Map(edits.get(edit.resourceId));
  weeks.set(edit.week, edit.hours);
  return new Map(edits).set(edit.resourceId, weeks);
}

/** A person as the API holds them with the weeks typed here over theirs, and their totals worked out again. */
export function withAllocationEdits(row: ResourceRow, edits: AllocationEdits): ResourceRow {
  const weeks = edits.get(row.id);
  return weeks === undefined
    ? row
    : withAllocationTotals({ ...row, allocation: { ...row.allocation, ...Object.fromEntries(weeks) } });
}

const WEEK_LABEL = new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", timeZone: "UTC" });

/** A week's Monday as a short date ("5 Oct"). */
export function weekLabelOf(week: string): string {
  return WEEK_LABEL.format(new Date(`${week}T00:00:00Z`));
}

/** How the detail panels book a week; features are read once, so the panels find it here. */
type ResourceBooking = (change: ResourceAllocationEdit) => void;

const ResourceBookingContext = React.createContext<ResourceBooking | null>(null);

/** One week's field, holding what was typed (so a refused value stays to be corrected), and the message saying why. */
function WeekHoursField({
  person,
  week,
  onHours,
}: {
  readonly person: ResourceRow;
  readonly week: string;
  readonly onHours: (hours: number) => void;
}): React.JSX.Element {
  const [draft, setDraft] = React.useState<number | null>((): number => allocationOf(person, week));
  const [message, setMessage] = React.useState<string | null>(null);
  const messageId = React.useId();
  return (
    <div className="flex flex-col gap-1">
      <NumberField
        size="sm"
        min={WEEKLY_HOURS_LIMITS.min}
        max={WEEKLY_HOURS_LIMITS.max}
        step={1}
        value={draft}
        aria-invalid={message !== null}
        onValueChange={(value): void => {
          setDraft(value);
          const read = readWeeklyHours(value);
          setMessage(read.ok ? null : read.message);
          if (read.ok) {
            onHours(read.hours);
          }
        }}
      >
        <NumberFieldScrubArea label={`Week of ${weekLabelOf(week)}`} />
        <NumberFieldGroup>
          <NumberFieldDecrement />
          <NumberFieldInput aria-describedby={message === null ? undefined : messageId} />
          <NumberFieldIncrement />
        </NumberFieldGroup>
      </NumberField>
      {message === null ? null : (
        <p id={messageId} className="text-xs text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}

/** A person's weeks as fields, inside their detail panel; nothing outside a plan or for a row that is not a person. */
export function ResourceWeeksEditor<TRow>({ original }: { readonly original: TRow }): React.JSX.Element | null {
  const edit = React.useContext(ResourceBookingContext);
  const parsed = ResourceRowSchema.safeParse(original);
  if (edit === null || !parsed.success) {
    return null;
  }
  const person = parsed.data;
  return (
    <div className="flex flex-col gap-3 p-3">
      <p className="text-sm text-muted-foreground">
        {person.name} can work {person.capacityHours} hours a week. A week above that is over-allocated.
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-3">
        {RESOURCE_PLANNING_WEEKS.map((week): React.JSX.Element => (
          <WeekHoursField
            key={week}
            person={person}
            week={week}
            onHours={(hours): void => {
              edit({ type: "resource.set-allocation", resourceId: person.id, week, hours });
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** A week's heat cell: tinted as a danger when the week is over the person's capacity. */
function weekColumn(week: string): DataTableColumnDef<ResourceRow> {
  return {
    id: week,
    header: weekLabelOf(week),
    accessorFn: (row): number => allocationOf(row, week),
    meta: { align: "end" },
    size: 88,
    cell: analyticsCell(
      cellRenderer<ResourceRow, "heatmap">("heatmap", {
        min: 0,
        max: 52,
        toneFor: (row) => (allocationOf(row, week) > row.capacityHours ? "danger" : "info"),
      }),
    ),
  };
}

const COLUMNS: readonly DataTableColumnDef<ResourceRow>[] = [
  {
    accessorKey: "name",
    header: "Person",
    size: 200,
    cell: analyticsCell(cellRenderer<ResourceRow, "avatar">("avatar", {})),
  },
  { accessorKey: "role", header: "Role", size: 120 },
  {
    accessorKey: "team",
    header: "Team",
    size: 120,
    cell: analyticsCell(cellRenderer<ResourceRow, "badge">("badge", { variant: "secondary" })),
  },
  {
    accessorKey: "projects",
    header: "Projects",
    size: 220,
    cell: analyticsCell(
      cellRenderer<ResourceRow, "chips">("chips", {
        chips: (row) => row.projects.map((label) => ({ label })),
        maxVisible: 2,
        variant: "outline",
      }),
    ),
  },
  {
    accessorKey: "capacityHours",
    header: "Capacity a week (h)",
    meta: { align: "end" },
    size: 100,
    cell: analyticsCell(cellRenderer<ResourceRow, "number">("number", {})),
  },
  ...RESOURCE_PLANNING_WEEKS.map(weekColumn),
  {
    accessorKey: "allocatedHours",
    header: "Allocated (h)",
    meta: { align: "end" },
    size: 100,
    cell: analyticsCell(cellRenderer<ResourceRow, "number">("number", {})),
  },
  {
    accessorKey: "totalCapacityHours",
    header: "Capacity (h)",
    meta: { align: "end" },
    size: 100,
    cell: analyticsCell(cellRenderer<ResourceRow, "number">("number", {})),
  },
  {
    accessorKey: "utilisation",
    header: "Utilisation",
    meta: { align: "end" },
    size: 100,
    cell: analyticsCell(cellRenderer<ResourceRow, "percentage">("percentage", {})),
  },
];

const FEATURES = [
  columnPinning(),
  virtualization({ columns: true, height: 520 }),
  keyboardNavigation(),
  detailPanel({ render: (row): React.ReactNode => <ResourceWeeksEditor original={row.original} /> }),
];

/** Extra scenario E6: twelve weeks of bookings per person, pinned totals, and each week edited in whole hours. */
export function DataTableExtraE06Example(): React.JSX.Element {
  const served = useShowcaseDatasetSource(RESOURCES_DATASET, ResourceRowSchema);
  const kpis = useExtraKpis(RESOURCES_DATASET);
  const [edits, setEdits] = React.useState<AllocationEdits>(new Map());
  const edit = React.useCallback((change: ResourceAllocationEdit): void => {
    setEdits((current): AllocationEdits => applyResourceAllocationEdit(current, change));
  }, []);
  const people = React.useMemo(
    (): GridQueryPort<ResourceRow> =>
      mappedSource(served, (person: ResourceRow): ResourceRow => withAllocationEdits(person, edits)),
    [served, edits],
  );
  return (
    <ExtraScenario kpis={kpis} kpiLabel="Key figures of the plan">
      <ResourceBookingContext.Provider value={edit}>
        <DataTable
          source={people}
          columns={COLUMNS}
          getRowId={(person): string => person.id}
          aria-label="Resource plan"
          features={FEATURES}
          initialState={{
            columnPinning: { start: ["name"], end: ["allocatedHours", "totalCapacityHours", "utilisation"] },
          }}
        />
      </ResourceBookingContext.Provider>
    </ExtraScenario>
  );
}
