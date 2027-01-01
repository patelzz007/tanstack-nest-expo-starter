import { gridRejected } from "@repo/ui-kit-logic";
import {
  DataTable,
  pagination,
  rowActions,
  type GridCommandPort,
  type GridCommandResult,
  type GridQueryPort,
  type GridRowActionCommand,
  type RowAction,
} from "@repo/ui/components/data-table";
import { toastMessage } from "@repo/ui/components/toast";
import { Copy, Eye, Send, Trash2 } from "lucide-react";
import * as React from "react";

import {
  type PlannedChanges,
  type RowChangesCommand,
  servedRowActionPort,
  servedTargetRows,
  useRowChanges,
} from "./data-table-extra-shared";
import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  type DocumentSection,
  useSectionsSource,
} from "./data-table-sample";

/** The API's twenty sections, its own copy for this example: its copies and removals change no other example's rows. */
export const ACTIONS_DATASET = "document-sections-actions";

/** How long publishing a section takes. */
const PUBLISH_LATENCY_MS = 800;

/**
 * Publishes a section as the API holds it now: it takes a moment, and it is refused for a section still in progress.
 * The answer is a command result, so the table shows the wait on the row's menu button and, on a refusal, the reason
 * with "Try again". A section deleted before its command arrived is refused at once. Publishing writes nothing.
 */
export function publishSection(
  section: DocumentSection | undefined,
  commandId: string,
  delay: number = PUBLISH_LATENCY_MS,
): Promise<GridCommandResult> {
  if (section === undefined) {
    return Promise.resolve({ kind: "rejected", commandId, reason: "The section was deleted", issues: [] });
  }
  return new Promise<GridCommandResult>((resolve): void => {
    setTimeout((): void => {
      if (section.status === "Done") {
        toastMessage.success({ title: `Published "${section.header}"` });
        resolve({ kind: "applied", commandId });
      } else {
        resolve({ kind: "rejected", commandId, reason: `"${section.header}" is still in progress`, issues: [] });
      }
    }, delay);
  });
}

/**
 * The write a Duplicate or Delete makes to a section as the API holds it now: a copy with "(copy)" after its title (the
 * API adds it last, under the next id), or its removal. A section already gone is refused.
 */
export function sectionWrites(section: DocumentSection | undefined, command: GridRowActionCommand): PlannedChanges {
  if (section === undefined) return { ok: false, reason: "The section was deleted" };
  if (command.actionId === "duplicate") {
    return {
      ok: true,
      changes: [{ kind: "copy", datasetId: ACTIONS_DATASET, rowId: section.id, changes: { header: `${section.header} (copy)` } }],
    };
  }
  return { ok: true, changes: [{ kind: "remove", datasetId: ACTIONS_DATASET, rowId: section.id, version: null }] };
}

/**
 * The port of the row menu: each action reads its section from the API again, so it acts on what the API holds.
 * Publish answers after `delay`; Duplicate and Delete are sent to the API as a copy and a removal.
 */
export function sectionActionsPort(
  source: GridQueryPort<DocumentSection>,
  changes: GridCommandPort<RowChangesCommand>,
  delay: number = PUBLISH_LATENCY_MS,
): GridCommandPort<GridRowActionCommand> {
  const writes = servedRowActionPort({ source, changes, idOf: getSectionId, plan: sectionWrites });
  return {
    execute: async (command, call): Promise<GridCommandResult> => {
      if (command.actionId !== "publish") return writes.execute(command, call);
      const found = await servedTargetRows(source, { kind: "rows", rowIds: [command.rowId] }, getSectionId, call);
      return found.ok
        ? publishSection(found.rows.at(0), command.commandId, delay)
        : gridRejected(command.commandId, found.reason);
    },
  };
}

/** The props of the example: how long publishing takes, which a test shortens. */
export interface DataTable3ExampleProps {
  readonly publishDelay?: number;
}

/**
 * The ⋯ menu at the end of each row, and the same menu on a right-click or Shift+F10. An action with `onSelect` runs in
 * the browser (View); an action without it is sent to the command port, which shows a spinner while it runs and a
 * "Try again" if it is refused: Publish, and Duplicate and Delete, which the API carries out (a copy goes last).
 * `destructive` marks the entry that removes something.
 */
export function DataTable3Example({ publishDelay = PUBLISH_LATENCY_MS }: DataTable3ExampleProps = {}): React.JSX.Element {
  const source = useSectionsSource(ACTIONS_DATASET);
  const changes = useRowChanges();

  const features = React.useMemo(() => {
    const actions: readonly RowAction[] = [
      // No `onSelect`: the table sends a `row.action` command to the port. Publishing an "In Process" section fails.
      { id: "publish", label: "Publish", icon: <Send aria-hidden="true" /> },
      {
        id: "view",
        label: "View",
        icon: <Eye aria-hidden="true" />,
        onSelect: (row): void => {
          toastMessage.info({
            title: `Viewing "${row.getValue<string>("header")}"`,
            description: "The whole section opens here",
          });
        },
      },
      { id: "duplicate", label: "Duplicate", icon: <Copy aria-hidden="true" /> },
      { id: "delete", label: "Delete", icon: <Trash2 aria-hidden="true" />, destructive: true },
    ];
    return [
      rowActions({
        actions,
        port: sectionActionsPort(source, changes, publishDelay),
        rowLabel: (row): string => row.getValue<string>("header"),
      }),
      pagination({ pageSizes: SECTION_PAGE_SIZES }),
    ];
  }, [source, changes, publishDelay]);

  return (
    <DataTable
      source={source}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={features}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
