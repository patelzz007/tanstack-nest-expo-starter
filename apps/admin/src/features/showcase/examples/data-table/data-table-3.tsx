import {
  DataTable,
  pagination,
  rowActions,
  type GridCommandPort,
  type GridCommandResult,
  type GridRowActionCommand,
  type RowAction,
} from "@repo/ui/components/data-table";
import { toastMessage } from "@repo/ui/components/toast";
import { Copy, Eye, Send, Trash2 } from "lucide-react";
import * as React from "react";

import {
  DOCUMENT_SECTIONS,
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  type DocumentSection,
} from "./data-table-sample";

/** How long the pretend server takes to publish a section. */
const PUBLISH_LATENCY_MS = 800;

/**
 * Publishes a section the way a request would: it takes a moment, and it is refused for a section still in progress.
 * The answer is a command result, so the table shows the wait on the row's menu button and, on a refusal, the reason
 * with "Try again". A section deleted before its command arrived is refused at once.
 */
export function publishSection(section: DocumentSection | undefined, commandId: string): Promise<GridCommandResult> {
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
    }, PUBLISH_LATENCY_MS);
  });
}

/** The section with `id`, or `undefined` once it is gone. */
function sectionWithId(sections: readonly DocumentSection[], id: string): DocumentSection | undefined {
  return sections.find((section): boolean => section.id === id);
}

/** `sections` with a copy of the section `id` right under it. */
export function withDuplicate(sections: readonly DocumentSection[], id: string): readonly DocumentSection[] {
  const position = sections.findIndex((section): boolean => section.id === id);
  const section = sections.at(position);
  if (position < 0 || section === undefined) return sections;
  const copy: DocumentSection = {
    ...section,
    id: `${section.id}-copy-${String(sections.length)}`,
    header: `${section.header} (copy)`,
  };
  return [...sections.slice(0, position + 1), copy, ...sections.slice(position + 1)];
}

/**
 * The ⋯ menu at the end of each row, and the same menu on a right-click or Shift+F10. An action with `onSelect` runs in
 * the browser; an action without it (Publish) is sent to the command port, which shows a spinner while it runs and a
 * "Try again" if it is refused. `destructive` marks the entry that removes something.
 */
export function DataTable3Example(): React.JSX.Element {
  const [sections, setSections] = React.useState<readonly DocumentSection[]>(DOCUMENT_SECTIONS);
  // A command's answer comes after the render that sent it: the port reads the sections as they are then.
  const latest = React.useRef(sections);
  React.useEffect((): void => {
    latest.current = sections;
  }, [sections]);

  // Built once: the table reads its feature list on its first render. The handlers only call state setters.
  const features = React.useMemo(() => {
    const publishPort: GridCommandPort<GridRowActionCommand> = {
      execute: (command: GridRowActionCommand): Promise<GridCommandResult> =>
        publishSection(sectionWithId(latest.current, command.rowId), command.commandId),
    };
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
      {
        id: "duplicate",
        label: "Duplicate",
        icon: <Copy aria-hidden="true" />,
        onSelect: (row): void => {
          setSections((current) => withDuplicate(current, row.id));
        },
      },
      {
        id: "delete",
        label: "Delete",
        icon: <Trash2 aria-hidden="true" />,
        destructive: true,
        onSelect: (row): void => {
          setSections((current) => current.filter((section): boolean => section.id !== row.id));
        },
      },
    ];
    return [
      rowActions({ actions, port: publishPort, rowLabel: (row): string => row.getValue<string>("header") }),
      pagination({ pageSizes: SECTION_PAGE_SIZES }),
    ];
  }, []);

  return (
    <DataTable
      data={sections}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={features}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
