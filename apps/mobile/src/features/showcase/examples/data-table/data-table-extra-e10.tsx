// E10 compliance tracker on a phone (issue #51, PRESETS.md "Mobile showcase"): each control a card, the nearest
// deadline first, overdue ones marked and found with a switch. "Mark reviewed" records today's review through a typed
// command, whose pure handler makes the change the API (`mobile-controls`) is sent; the evidence still missing is on
// every card. The API sorts, filters and pages the controls.

import type { GridFilterGroup, ShowcaseCellValue } from "@repo/contracts";
import { MobileControlRowSchema } from "@repo/contracts/showcase/mobile";
import type { DataTableSorting } from "@repo/ui-kit-logic";
import { Badge, type BadgeTone } from "@repo/ui-native/components/badge";
import {
  DataTable,
  type DataTableAction,
  type DataTableBoundAction,
  type DataTableColumn,
  type DataTableFilter,
} from "@repo/ui-native/components/data-table";
import { DataTableCard } from "@repo/ui-native/components/data-table-card";
import { Switch } from "@repo/ui-native/components/switch";
import { useGridTimeZone } from "@repo/ui-native/lib/grid-time-zone";
import ClipboardCheckIcon from "lucide-react-native/icons/clipboard-check";
import * as React from "react";
import { View } from "react-native";

import { useToast } from "../../../../providers/toast";
import { changeShowcaseRows, useShowcaseTable } from "../showcase-table-source";
import { type ExtraControl, EXTRA_AS_OF_MS, extraDateText, extraInstantText } from "./data-table-extra-sample";

const CONTROLS_DATASET = "mobile-controls";
const PAGE_SIZE = 5;
/** The nearest deadline first (a calendar day sorts as its text). */
const BY_DEADLINE: DataTableSorting = [{ id: "deadline", desc: false }];
/** Only the overdue controls: the caller's own filter, joined with the table's. */
const OVERDUE_ONLY: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "overdue", operator: "eq", value: true }],
};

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

/** The change a review makes: the control's review time. */
export function reviewChange(command: MarkControlReviewed): Readonly<Record<string, ShowcaseCellValue>> {
  return { lastReviewedAt: command.reviewedAt };
}

/** A control's id, which the table tracks rows by. */
function controlId(row: ExtraControl): string {
  return row.id;
}

/** The evidence a control has, of what it needs: "3 of 5". */
export function evidenceText(control: ExtraControl): string {
  return `${String(control.evidenceCount)} of ${String(control.evidenceRequired)}`;
}

const FILTERS: readonly DataTableFilter[] = [
  {
    key: "status",
    label: "Status",
    options: [
      { value: "in-progress", label: "In progress" },
      { value: "not-started", label: "Not started" },
      { value: "complete", label: "Complete" },
    ],
  },
  {
    key: "framework",
    label: "Framework",
    options: ["ISO 27001", "PDPA 2010", "SOC 2", "PCI DSS"].map((value: string) => ({ value, label: value })),
  },
];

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
    // Overdue comes before the status, so the server sorts this column by the status it reads alongside.
    field: "status",
    value: (row: ExtraControl): string => controlLook(row).label,
  },
  { id: "deadline", header: "Deadline", value: (row: ExtraControl): string => row.deadline },
  {
    id: "evidence",
    header: "Evidence",
    width: "sm",
    field: "evidenceProgress",
    value: (row: ExtraControl): number => row.evidenceProgress,
  },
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
  const toast = useToast();
  const { source, facets, commands } = useShowcaseTable(CONTROLS_DATASET, MobileControlRowSchema);
  const [overdueOnly, setOverdueOnly] = React.useState(false);
  const renderCard = React.useMemo(() => controlCard(timeZone), [timeZone]);
  const actions = React.useMemo(
    (): DataTableAction<ExtraControl>[] => [
      {
        key: "mark-reviewed",
        label: "Mark reviewed",
        description: "Record today's review of this control",
        icon: ClipboardCheckIcon,
        onPress: (row: ExtraControl): void => {
          const command: MarkControlReviewed = { kind: "control.mark-reviewed", controlId: row.id, reviewedAt: EXTRA_AS_OF_MS };
          void changeShowcaseRows(commands, [command.controlId], reviewChange(command)).then((applied: boolean): void => {
            if (!applied) {
              toast.error("Nothing was changed. Try again.", { title: "The review was not recorded" });
            }
          });
        },
      },
    ],
    [commands, toast],
  );
  return (
    <View className="w-full gap-4">
      <Switch label="Overdue only" checked={overdueOnly} onChange={setOverdueOnly} />
      <DataTable
        source={source}
        getRowId={controlId}
        facets={facets}
        filter={overdueOnly ? OVERDUE_ONLY : null}
        initialSorting={BY_DEADLINE}
        columns={CONTROL_COLUMNS}
        filters={FILTERS}
        actions={actions}
        renderCard={renderCard}
        pageSize={PAGE_SIZE}
        title="Compliance controls"
        description="The nearest deadline first. Turn on Overdue only, or filter by status."
      />
    </View>
  );
}
