import { gridApplied, gridRejected } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  DataTable,
  draftRows,
  rowCommands,
  rowStatus,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridCommandPort,
  type GridCommandResult,
  type GridRowCreateCommand,
  type GridRowDeleteCommand,
  type GridRowDuplicateCommand,
  type GridRowRestoreCommand,
  type GridRowStatus,
} from "@repo/ui/components/data-table";
import { Input } from "@repo/ui/components/input";
import { RotateCcw } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { DataTableFrame } from "./data-table-frame";
import { DOCUMENT_SECTIONS, getSectionId, NUMERIC_META, SectionStatusBadge, type DocumentSection } from "./data-table-sample";

const SHOWN_SECTION_COUNT = 5;
const SAVED_SECTIONS: readonly DocumentSection[] = DOCUMENT_SECTIONS.slice(0, SHOWN_SECTION_COUNT);

/** What is unsaved about a row: added, edited, or marked for deletion. A row with no mark is as saved. */
const sectionMarkSchema = z.enum(["new", "dirty", "deleted"]);
export type SectionMark = z.output<typeof sectionMarkSchema>;

/** The draft: the rows as edited, and what is unsaved about them. One object, so every change is one state update. */
export interface Draft {
  readonly sections: readonly DocumentSection[];
  /** Each unsaved row's mark, by row id. A `Map`, so a row id never reaches an object's prototype. */
  readonly marks: ReadonlyMap<string, SectionMark>;
  /** How many sections were added, so each new one gets its own id. */
  readonly addedCount: number;
}

export const SAVED_DRAFT: Draft = { sections: SAVED_SECTIONS, marks: new Map(), addedCount: 0 };

/** A cell changed in place. */
export interface SectionEdit {
  readonly rowId: string;
  readonly columnId: "header" | "reviewer";
  readonly value: string;
}

/** The marks with one mark set, or taken off with `null`. */
function withMark(
  marks: ReadonlyMap<string, SectionMark>,
  id: string,
  mark: SectionMark | null,
): ReadonlyMap<string, SectionMark> {
  const next = new Map(marks);
  if (mark === null) next.delete(id);
  else next.set(id, mark);
  return next;
}

/** A new section at the end, marked new, with its own id; the values are the ones filled in above the table. */
export function addSection(draft: Draft, values: DocumentSection = newSectionValues()): Draft {
  const id = `new-${String(draft.addedCount + 1)}`;
  return {
    sections: [...draft.sections, { ...values, id }],
    marks: withMark(draft.marks, id, "new"),
    addedCount: draft.addedCount + 1,
  };
}

/** A copy of a section under it, marked new. */
export function duplicateSection(draft: Draft, id: string): Draft {
  const position = draft.sections.findIndex((section) => section.id === id);
  const original = draft.sections.at(position);
  if (position < 0 || original === undefined) return draft;
  const copyId = `new-${String(draft.addedCount + 1)}`;
  const copy: DocumentSection = { ...original, id: copyId, header: `${original.header} (copy)` };
  return {
    sections: [...draft.sections.slice(0, position + 1), copy, ...draft.sections.slice(position + 1)],
    marks: withMark(draft.marks, id, "new"),
    addedCount: draft.addedCount + 1,
  };
}

/**
 * An edit marks a saved row dirty; a new row stays new, since it is unsaved either way. The text is kept as typed, even
 * empty, so a title can be cleared and retyped; Save waits until every section has a title.
 */
export function editSection(draft: Draft, edit: SectionEdit): Draft {
  return {
    ...draft,
    sections: draft.sections.map((section): DocumentSection => {
      if (section.id !== edit.rowId) return section;
      return edit.columnId === "header" ? { ...section, header: edit.value } : { ...section, reviewer: edit.value };
    }),
    marks: draft.marks.has(edit.rowId) ? draft.marks : withMark(draft.marks, edit.rowId, "dirty"),
  };
}

/** A new row is dropped at once; a saved row is marked deleted until the save, and the same action restores it. */
export function toggleDeleted(draft: Draft, id: string): Draft {
  const mark = draft.marks.get(id);
  if (mark === "new") {
    return { ...draft, sections: draft.sections.filter((section) => section.id !== id), marks: withMark(draft.marks, id, null) };
  }
  return { ...draft, marks: withMark(draft.marks, id, mark === "deleted" ? null : "deleted") };
}

/** Whether a section has no title yet: the draft cannot be saved until each has one. */
export function hasUntitled(draft: Draft): boolean {
  return draft.sections.some((section) => section.header.trim() === "");
}

/** Saving removes the rows marked deleted and clears every mark. */
export function saveDraft(draft: Draft): Draft {
  return { ...draft, sections: draft.sections.filter((section) => draft.marks.get(section.id) !== "deleted"), marks: new Map() };
}

/** A new section's starting values. */
function newSectionValues(): DocumentSection {
  return { id: "draft", header: "", type: "Narrative", status: "In Process", target: 0, limit: 0, reviewer: "" };
}

/**
 * A row as the table gets it: the section, its mark, and the name its fields are labelled with (the saved title, so a
 * field keeps its name while its title is typed).
 */
interface MarkedSection extends DocumentSection {
  readonly mark: SectionMark | null;
  readonly name: string;
}

/** The mark of a table row, read from the row's data. */
const markedSchema = z.object({ mark: sectionMarkSchema.nullable() });

/** The mark in a table row's data; slot callbacks get rows of any type, so the data is read through a schema. */
export function markOf<TData>(original: TData): SectionMark | null {
  const parsed = markedSchema.safeParse(original);
  return parsed.success ? parsed.data.mark : null;
}

/** How each mark shows in the status column. */
const STATUS_OF_MARK: Readonly<Record<SectionMark, GridRowStatus>> = { new: "draft", dirty: "draft", deleted: "deleted" };

/** The rows a command names; every command here names rows one by one, since the table selects no "all matching". */
function rowIdsOf(command: GridRowDuplicateCommand | GridRowDeleteCommand | GridRowRestoreCommand): readonly string[] {
  return command.target.kind === "rows" ? command.target.rowIds : [];
}

/** A change to the draft, as the commands make it. */
type DraftUpdate = (update: (current: Draft) => Draft) => void;

/**
 * Applies a row command to the draft, never to the saved rows: duplicate adds copies marked new, delete marks rows for
 * deletion (a new row goes at once), restore takes the mark off. Nothing is written until Save.
 */
export function applyRowCommand(
  draft: Draft,
  command: GridRowDuplicateCommand | GridRowDeleteCommand | GridRowRestoreCommand,
): Draft {
  return rowIdsOf(command).reduce((current: Draft, id: string): Draft => {
    if (command.type === "row.duplicate") return duplicateSection(current, id);
    const deleted = current.marks.get(id) === "deleted";
    const wanted = command.type === "row.delete";
    return deleted === wanted ? current : toggleDeleted(current, id);
  }, draft);
}

/** The ports of the table's commands, over the draft: each command changes it and is applied at once. */
function draftPorts(update: DraftUpdate): {
  readonly create: GridCommandPort<GridRowCreateCommand<DocumentSection>>;
  readonly rows: GridCommandPort<GridRowDuplicateCommand | GridRowDeleteCommand | GridRowRestoreCommand>;
} {
  return {
    create: {
      execute: async (command): Promise<GridCommandResult> => {
        if (command.row.header.trim() === "") return gridRejected(command.commandId, "A section needs a title");
        update((current) => addSection(current, command.row));
        return gridApplied(command.commandId);
      },
    },
    rows: {
      execute: async (command): Promise<GridCommandResult> => {
        update((current) => applyRowCommand(current, command));
        return gridApplied(command.commandId);
      },
    },
  };
}

interface TextCellProps {
  readonly section: MarkedSection;
  readonly columnId: "header" | "reviewer";
  readonly label: string;
  readonly onEdit: (edit: SectionEdit) => void;
}

/** A text cell edited in place: the field writes to the draft on every keystroke, and the row turns dirty. */
function TextCell({ section, columnId, label, onEdit }: TextCellProps): React.JSX.Element {
  const handleChange = React.useCallback(
    (event: React.ChangeEvent<HTMLInputElement>): void => {
      onEdit({ rowId: section.id, columnId, value: event.currentTarget.value });
    },
    [onEdit, section.id, columnId],
  );
  return (
    <Input
      size="sm"
      value={section[columnId]}
      onChange={handleChange}
      disabled={section.mark === "deleted"}
      aria-label={`${label} of ${section.name === "" ? "an untitled section" : section.name}`}
    />
  );
}

/** The columns, with the title and the reviewer edited in place. */
function columnsFor(onEdit: (edit: SectionEdit) => void): readonly DataTableColumnDef<MarkedSection>[] {
  return [
    {
      accessorKey: "header",
      header: "Section",
      size: 260,
      cell: ({ row }): React.JSX.Element => <TextCell section={row.original} columnId="header" label="Title" onEdit={onEdit} />,
    },
    {
      accessorKey: "status",
      header: "Status",
      size: 140,
      cell: ({ row }): React.JSX.Element => <SectionStatusBadge status={row.original.status} />,
    },
    { accessorKey: "target", header: "Target", size: 100, meta: NUMERIC_META },
    { accessorKey: "limit", header: "Limit", size: 100, meta: NUMERIC_META },
    {
      accessorKey: "reviewer",
      header: "Reviewer",
      size: 180,
      cell: ({ row }): React.JSX.Element => (
        <TextCell section={row.original} columnId="reviewer" label="Reviewer" onEdit={onEdit} />
      ),
    },
  ];
}

interface DraftEditorProps {
  readonly draft: DocumentSection;
  readonly change: (next: DocumentSection) => void;
}

/** The fields of a new section, above the table until it is added. */
function DraftEditor({ draft, change }: DraftEditorProps): React.JSX.Element {
  return (
    <div className="flex flex-wrap gap-2">
      <Input
        size="sm"
        className="w-64"
        aria-label="Title of the new section"
        placeholder="Title"
        value={draft.header}
        onChange={(event): void => change({ ...draft, header: event.currentTarget.value })}
      />
      <Input
        size="sm"
        className="w-48"
        aria-label="Reviewer of the new section"
        placeholder="Reviewer"
        value={draft.reviewer}
        onChange={(event): void => change({ ...draft, reviewer: event.currentTarget.value })}
      />
    </div>
  );
}

/** The features over the draft: new rows filled in above the table, a row menu to duplicate, delete and restore, and each row's mark. */
function featuresFor(update: DraftUpdate): readonly DataTableFeature[] {
  const ports = draftPorts(update);
  return [
    draftRows<DocumentSection>({
      port: ports.create,
      createDraft: newSectionValues,
      renderEditor: (draft, change): React.ReactNode => <DraftEditor draft={draft} change={change} />,
      labels: { add: "Add section", save: "Add", draft: (number: number): string => `New section ${String(number)}` },
    }),
    rowCommands({
      port: ports.rows,
      isDeleted: (row): boolean => markOf(row.original) === "deleted",
      rowLabel: (row): string => row.getValue<string>("header"),
    }),
    rowStatus({
      statusOf: (row): GridRowStatus | null => {
        const mark = markOf(row.original);
        return mark === null ? null : STATUS_OF_MARK[mark];
      },
      labels: { status: { draft: "Unsaved", deleted: "Marked for deletion" } },
    }),
  ];
}

/** What the heading says about the draft: saved, how many changes wait, or that a title is missing. */
function descriptionOf(unsavedCount: number, untitled: boolean): string {
  if (untitled) return "Give every section a title to save.";
  if (unsavedCount === 0) return "Everything is saved.";
  return `${String(unsavedCount)} unsaved ${unsavedCount === 1 ? "change" : "changes"}`;
}

/**
 * Create, edit and delete with nothing written until Save. New sections are filled in above the table, titles and
 * reviewers are edited in place, and each row's menu duplicates, deletes or restores it. `rowStatus` marks every
 * unsaved row: "Unsaved" for a new or edited one, "Marked for deletion" (muted) for a deleted one.
 */
export function DataTable26Example(): React.JSX.Element {
  const [draft, setDraft] = React.useState<Draft>(SAVED_DRAFT);
  const [saved, setSaved] = React.useState<Draft>(SAVED_DRAFT);
  // Built once, on the first render: the table reads its feature list once, and the state setter never changes.
  const [features] = React.useState((): readonly DataTableFeature[] => featuresFor(setDraft));
  const unsavedCount = draft.marks.size;
  const untitled = hasUntitled(draft);

  const handleEdit = React.useCallback((edit: SectionEdit): void => {
    setDraft((current) => editSection(current, edit));
  }, []);
  const columns = React.useMemo((): readonly DataTableColumnDef<MarkedSection>[] => columnsFor(handleEdit), [handleEdit]);
  const rows = React.useMemo((): readonly MarkedSection[] => {
    const savedNames = new Map(saved.sections.map((section): [string, string] => [section.id, section.header]));
    return draft.sections.map((section): MarkedSection => ({
      ...section,
      mark: draft.marks.get(section.id) ?? null,
      name: savedNames.get(section.id) ?? section.header,
    }));
  }, [draft, saved]);

  const handleSave = React.useCallback((): void => {
    const next = saveDraft(draft);
    setDraft(next);
    setSaved(next);
  }, [draft]);
  const handleDiscard = React.useCallback((): void => {
    setDraft(saved);
  }, [saved]);

  return (
    <DataTableFrame
      title="Proposal sections"
      description={descriptionOf(unsavedCount, untitled)}
      actions={
        <>
          <Button size="sm" variant="ghost" disabled={unsavedCount === 0} onClick={handleDiscard}>
            <RotateCcw aria-hidden="true" />
            Discard
          </Button>
          <Button size="sm" disabled={unsavedCount === 0 || untitled} onClick={handleSave}>
            Save
          </Button>
        </>
      }
    >
      <DataTable data={rows} columns={columns} getRowId={getSectionId} aria-label="Proposal sections" features={features} />
    </DataTableFrame>
  );
}
