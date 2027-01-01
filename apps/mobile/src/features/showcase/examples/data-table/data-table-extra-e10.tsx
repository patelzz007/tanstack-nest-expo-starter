// E10 compliance tracker on a phone (issue #51, PRESETS.md "Mobile showcase"): each control a card, the nearest
// deadline first, overdue ones marked and found with a filter. "Mark reviewed" records today's review through a typed
// command and a pure handler; the evidence still missing is on every card.

import type { DataTableClientPagination } from "@repo/ui-kit-logic";
import { Badge, type BadgeTone } from "@repo/ui-native/components/badge";
import {
  DataTable,
  type DataTableAction,
  type DataTableBoundAction,
  type DataTableColumn,
  type DataTableFilter,
} from "@repo/ui-native/components/data-table";
import { DataTableCard } from "@repo/ui-native/components/data-table-card";
import { useGridTimeZone } from "@repo/ui-native/lib/grid-time-zone";
import ClipboardCheckIcon from "lucide-react-native/icons/clipboard-check";
import * as React from "react";

import { type ExtraControl, EXTRA_AS_OF_MS, extraControls, extraDateText, extraInstantText } from "./data-table-extra-sample";

const CONTROL_SEED = 0x0e_10;
const CONTROL_COUNT = 16;
const PAGE_SIZE = 5;

/** What a control's state reads, and its badge's tone: overdue comes before the status. */
export function controlLook(control: ExtraControl): { readonly label: string; readonly tone: BadgeTone } {
  if (control.overdue) {
    return { label: "Overdue", tone: "destructive" };
  }
  if (control.status === "complete") {
    return { label: "Complete", tone: "success" };
  }
  return control.status === "in-progress" ? { label: "In progress", tone: "info" } : { label: "Not started", tone: "neutral" };
}

/** Records a review of one control at `reviewedAt` (epoch ms). */
export interface MarkControlReviewed {
  readonly kind: "control.mark-reviewed";
  readonly controlId: string;
  readonly reviewedAt: number;
}

/** Applies a review: the control with that id gets the review time; every other control stays the same object. */
export function markControlReviewed(controls: readonly ExtraControl[], command: MarkControlReviewed): ExtraControl[] {
  return controls.map((control: ExtraControl): ExtraControl =>
    control.id === command.controlId ? { ...control, lastReviewedAt: command.reviewedAt } : control,
  );
}

/** The controls, the nearest deadline first (a calendar day sorts as its text); a tie keeps the id order. */
export function byDeadline(controls: readonly ExtraControl[]): ExtraControl[] {
  const copy = [...controls];
  copy.sort((left: ExtraControl, right: ExtraControl): number => left.deadline.localeCompare(right.deadline));
  return copy;
}

/** The evidence a control has, of what it needs: "3 of 5". */
export function evidenceText(control: ExtraControl): string {
  return `${String(control.evidenceCount)} of ${String(control.evidenceRequired)}`;
}

const FILTERS: readonly DataTableFilter[] = [
  {
    key: "state",
    label: "State",
    options: ["Overdue", "In progress", "Not started", "Complete"].map((value: string) => ({ value, label: value })),
  },
  {
    key: "framework",
    label: "Framework",
    options: ["ISO 27001", "PDPA 2010", "SOC 2", "PCI DSS"].map((value: string) => ({ value, label: value })),
  },
];

const PAGINATION: DataTableClientPagination<ExtraControl> = {
  mode: "client",
  getRowId: (row: ExtraControl): string => row.id,
};

/** A control's state as a badge. */
function ControlStateBadge({ control }: { readonly control: ExtraControl }): React.JSX.Element {
  const look = controlLook(control);
  return <Badge label={look.label} tone={look.tone} variant="light" size="sm" />;
}

export const CONTROL_COLUMNS: readonly DataTableColumn<ExtraControl>[] = [
  { id: "control", header: "Control", width: "lg", value: (row: ExtraControl): string => row.control },
  { id: "framework", header: "Framework", value: (row: ExtraControl): string => row.framework },
  {
    id: "state",
    header: "State",
    value: (row: ExtraControl): string => controlLook(row).label,
  },
  { id: "deadline", header: "Deadline", value: (row: ExtraControl): string => row.deadline },
  { id: "evidence", header: "Evidence", width: "sm", value: (row: ExtraControl): number => row.evidenceProgress },
  { id: "owner", header: "Owner", width: "lg", value: (row: ExtraControl): string => row.owner },
];

/** Each control as a card: its name and framework, its state, then the deadline and the evidence. */
function controlCard(timeZone: string): (row: ExtraControl, actions: readonly DataTableBoundAction[]) => React.ReactNode {
  return (row: ExtraControl, actions: readonly DataTableBoundAction[]): React.ReactNode => (
    <DataTableCard
      title={row.control}
      subtitle={`${row.framework} · ${row.id}`}
      badge={<ControlStateBadge control={row} />}
      fields={[
        { label: "Deadline", value: extraDateText(row.deadline) },
        { label: "Evidence", value: evidenceText(row) },
        { label: "Owner", value: row.owner },
        { label: "Last reviewed", value: extraInstantText(row.lastReviewedAt, timeZone) },
      ]}
      actions={actions}
    />
  );
}

export function DataTableExtraE10Example(): React.JSX.Element {
  const timeZone = useGridTimeZone();
  const [controls, setControls] = React.useState((): readonly ExtraControl[] =>
    byDeadline(extraControls(CONTROL_SEED, CONTROL_COUNT)),
  );
  const renderCard = React.useMemo(() => controlCard(timeZone), [timeZone]);
  const actions = React.useMemo(
    (): DataTableAction<ExtraControl>[] => [
      {
        key: "mark-reviewed",
        label: "Mark reviewed",
        description: "Record today's review of this control",
        icon: ClipboardCheckIcon,
        onPress: (row: ExtraControl): void => {
          setControls((current: readonly ExtraControl[]): ExtraControl[] =>
            markControlReviewed(current, { kind: "control.mark-reviewed", controlId: row.id, reviewedAt: EXTRA_AS_OF_MS }),
          );
        },
      },
    ],
    [],
  );
  return (
    <DataTable
      data={controls}
      columns={CONTROL_COLUMNS}
      filters={FILTERS}
      actions={actions}
      renderCard={renderCard}
      pagination={PAGINATION}
      pageSize={PAGE_SIZE}
      title="Compliance controls"
      description="The nearest deadline first. Filter by state to find the overdue controls."
    />
  );
}
