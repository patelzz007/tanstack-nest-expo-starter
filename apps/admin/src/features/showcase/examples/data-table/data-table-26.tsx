import type { GridPage } from "@repo/contracts";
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
  type GridQueryPort,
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

import type { ShowcaseRowWrite } from "@/features/showcase/application/showcase-dataset-source";

import { type ServedRows, servedTargetRows, turnedSource, useRowChanges } from "./data-table-extra-shared";
import { DataTableFrame } from "./data-table-frame";
import { getSectionId, NUMERIC_META, SectionStatusBadge, type DocumentSection, useSectionsSource } from "./data-table-sample";

/** The API's first five sections, this example's own copy: Save writes to it and to no other example's rows. */
export const DRAFTS_DATASET = "document-sections-drafts";

/** What is unsaved about a row: added, edited, or marked for deletion. A row with no mark is as saved. */
const sectionMarkSchema = z.enum(["new", "dirty", "deleted"]);
export type SectionMark = z.output<typeof sectionMarkSchema>;

/** The fields edited in place. */
export type EditedField = "header" | "reviewer";

/**
 * The draft over the API's rows: what was typed into saved rows, each unsaved row's mark, and the sections added.
 * One object, so every change is one state update. The saved rows stay the API's until Save sends the draft.
 */
export interface Draft {
  /** The text typed into each saved row, by row id. A `Map`, so a row id never reaches an object's prototype. */
  readonly edits: ReadonlyMap<string, Partial<Record<EditedField, string>>>;
  /** Each unsaved row's mark, by row id. */
  readonly marks: ReadonlyMap<string, SectionMark>;
  /** The sections added, in order, each under an id of its own until the API gives it one. */
  readonly added: readonly DocumentSection[];
  /** How many sections were added, so each new one gets its own id. */
  readonly addedCount: number;
}

export const SAVED_DRAFT: Draft = { edits: new Map(), marks: new Map(), added: [], addedCount: 0 };

/** A cell changed in place. */
export interface SectionEdit {
  readonly rowId: string;
  readonly columnId: EditedField;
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

/** A saved section as the draft shows it: with what was typed into it. */
export function drafted(draft: Draft, section: DocumentSection): DocumentSection {
  return { ...section, ...draft.edits.get(section.id) };
}

/** A new section at the end, marked new, with its own id; the values are the ones filled in above the table. */
export function addSection(draft: Draft, values: DocumentSection = newSectionValues()): Draft {
  const id = `new-${String(draft.addedCount + 1)}`;
  return {
    ...draft,
    added: [...draft.added, { ...values, id }],
    marks: withMark(draft.marks, id, "new"),
    addedCount: draft.addedCount + 1,
  };
}

/** A copy of a section (as the draft shows it) at the end, marked new. */
export function duplicateSection(draft: Draft, original: DocumentSection): Draft {
  return addSection(draft, { ...original, header: `${original.header} (copy)` });
}

/**
 * An edit marks a saved row dirty; a new row stays new, since it is unsaved either way. The text is kept as typed, even
 * empty, so a title can be cleared and retyped; Save waits until every section has a title.
 */
export function editSection(draft: Draft, edit: SectionEdit): Draft {
  const mark = draft.marks.get(edit.rowId);
  if (mark === "new") {
    return {
      ...draft,
      added: draft.added.map((section): DocumentSection =>
        section.id === edit.rowId ? { ...section, [edit.columnId]: edit.value } : section,
      ),
    };
  }
  const edits = new Map(draft.edits);
  edits.set(edit.rowId, { ...draft.edits.get(edit.rowId), [edit.columnId]: edit.value });
  return { ...draft, edits, marks: mark === undefined ? withMark(draft.marks, edit.rowId, "dirty") : draft.marks };
}

/** A new row is dropped at once; a saved row is marked deleted until the save, and the same action restores it. */
export function toggleDeleted(draft: Draft, id: string): Draft {
  const mark = draft.marks.get(id);
  if (mark === "new") {
    return { ...draft, added: draft.added.filter((section) => section.id !== id), marks: withMark(draft.marks, id, null) };
  }
  if (mark === "deleted") return { ...draft, marks: withMark(draft.marks, id, draft.edits.has(id) ? "dirty" : null) };
  return { ...draft, marks: withMark(draft.marks, id, "deleted") };
}

/** Whether a section has no title yet: the draft cannot be saved until each has one. */
export function hasUntitled(draft: Draft): boolean {
  const typed = [...draft.edits.values()].flatMap((edit): string[] => (edit.header === undefined ? [] : [edit.header]));
  return [...typed, ...draft.added.map((section): string => section.header)].some((header) => header.trim() === "");
}

/**
 * What Save sends to the API, as one command: each edited row's typed fields, each row marked deleted removed, and
 * each added section (the API makes its id). Nothing of a row marked deleted is changed first.
 */
export function draftWrites(draft: Draft): readonly ShowcaseRowWrite[] {
  const changes = [...draft.edits].flatMap(([rowId, edit]): ShowcaseRowWrite[] =>
    draft.marks.get(rowId) === "dirty" ? [{ datasetId: DRAFTS_DATASET, rowId, changes: { ...edit }, version: null }] : [],
  );
  const removals = [...draft.marks].flatMap(([rowId, mark]): ShowcaseRowWrite[] =>
    mark === "deleted" ? [{ kind: "remove", datasetId: DRAFTS_DATASET, rowId, version: null }] : [],
  );
  const additions = draft.added.map(({ id, header, type, status, target, limit, reviewer }): ShowcaseRowWrite => ({
    kind: "add",
    datasetId: DRAFTS_DATASET,
    values: { header, type, status, target, limit, reviewer },
    draftId: id,
  }));
  return [...changes, ...removals, ...additions];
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
 * Applies a row command to the draft, never to the saved rows: duplicate adds copies marked new (of the sections in
 * `originals`, as the draft shows them, or of added ones), delete marks rows for deletion (a new row goes at once),
 * restore takes the mark off. Nothing is written until Save.
 */
export function applyRowCommand(
  draft: Draft,
  command: GridRowDuplicateCommand | GridRowDeleteCommand | GridRowRestoreCommand,
  originals: ReadonlyMap<string, DocumentSection> = new Map(),
): Draft {
  return rowIdsOf(command).reduce((current: Draft, id: string): Draft => {
    if (command.type === "row.duplicate") {
      const saved = originals.get(id);
      const original =
        saved === undefined ? current.added.find((section): boolean => section.id === id) : drafted(current, saved);
      return original === undefined ? current : duplicateSection(current, original);
    }
    const deleted = current.marks.get(id) === "deleted";
    const wanted = command.type === "row.delete";
    return deleted === wanted ? current : toggleDeleted(current, id);
  }, draft);
}

/**
 * The ports of the table's commands, over the draft: each command changes it and is applied at once. A duplicate of a
 * saved section reads it from the API first, so the copy holds what the API holds, with what was typed into it.
 */
export function draftPorts(
  update: DraftUpdate,
  saved: GridQueryPort<DocumentSection>,
): {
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
      execute: async (command, call): Promise<GridCommandResult> => {
        const savedIds = rowIdsOf(command).filter((id): boolean => !id.startsWith("new-"));
        const found: ServedRows<DocumentSection> =
          command.type === "row.duplicate"
            ? await servedTargetRows(saved, { kind: "rows", rowIds: savedIds }, getSectionId, call)
            : { ok: true, rows: [] };
        if (!found.ok) return gridRejected(command.commandId, found.reason);
        const originals = new Map(found.rows.map((section): [string, DocumentSection] => [section.id, section]));
        update((current) => applyRowCommand(current, command, originals));
        return gridApplied(command.commandId);
      },
    },
  };
}

/** The rows the table shows: the API's page with the draft on it, then the sections added, each with its mark and name. */
export function draftedPage(page: GridPage<DocumentSection>, draft: Draft): GridPage<MarkedSection> {
  const saved = page.rows.map((section): MarkedSection => ({
    ...drafted(draft, section),
    mark: draft.marks.get(section.id) ?? null,
    name: section.header,
  }));
  const added = draft.added.map((section): MarkedSection => ({ ...section, mark: "new", name: section.header }));
  return { ...page, rows: [...saved, ...added], total: page.total === null ? null : page.total + added.length };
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
function featuresFor(update: DraftUpdate, saved: GridQueryPort<DocumentSection>): readonly DataTableFeature[] {
  const ports = draftPorts(update, saved);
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

/** What the heading says about the draft: saved, how many changes wait, that a title is missing, or why a save failed. */
function descriptionOf(unsavedCount: number, untitled: boolean, refusal: string | null): string {
  if (refusal !== null) return `Not saved: ${refusal}`;
  if (untitled) return "Give every section a title to save.";
  if (unsavedCount === 0) return "Everything is saved.";
  return `${String(unsavedCount)} unsaved ${unsavedCount === 1 ? "change" : "changes"}`;
}

/** Why a save was not carried out, in a sentence. */
function refusalOf(result: GridCommandResult): string | null {
  switch (result.kind) {
    case "applied":
      return null;
    case "rejected":
      return result.reason;
    case "conflict":
      return "the sections changed meanwhile. Discard, then try again.";
  }
}

/**
 * Create, edit and delete with nothing written until Save. The saved rows are the API's; new sections are filled in
 * above the table, titles and reviewers are edited in place, and each row's menu duplicates, deletes or restores it.
 * `rowStatus` marks every unsaved row: "Unsaved" for a new or edited one, "Marked for deletion" (muted) for a deleted
 * one. Save sends the whole draft to the API as one command; Discard drops it.
 */
export function DataTable26Example(): React.JSX.Element {
  const saved = useSectionsSource(DRAFTS_DATASET);
  const changes = useRowChanges();
  const [draft, setDraft] = React.useState<Draft>(SAVED_DRAFT);
  const [saving, setSaving] = React.useState(false);
  const [refusal, setRefusal] = React.useState<string | null>(null);
  // The table reads its feature list once; the state setter never changes, and the API's port is made once per client.
  const features = React.useMemo((): readonly DataTableFeature[] => featuresFor(setDraft, saved), [saved]);
  const source = React.useMemo(
    (): GridQueryPort<MarkedSection> => turnedSource(saved, (page) => draftedPage(page, draft)),
    [saved, draft],
  );
  const unsavedCount = draft.marks.size;
  const untitled = hasUntitled(draft);

  const handleEdit = React.useCallback((edit: SectionEdit): void => {
    setDraft((current) => editSection(current, edit));
  }, []);
  const columns = React.useMemo((): readonly DataTableColumnDef<MarkedSection>[] => columnsFor(handleEdit), [handleEdit]);

  const handleSave = React.useCallback(async (): Promise<void> => {
    setSaving(true);
    const result = await changes.execute(
      { type: "showcase.change-rows", commandId: crypto.randomUUID(), changes: draftWrites(draft) },
      {},
    );
    setSaving(false);
    const reason = refusalOf(result);
    setRefusal(reason);
    if (reason === null) setDraft(SAVED_DRAFT);
  }, [changes, draft]);
  const handleDiscard = React.useCallback((): void => {
    setDraft(SAVED_DRAFT);
    setRefusal(null);
  }, []);

  return (
    <DataTableFrame
      title="Proposal sections"
      description={descriptionOf(unsavedCount, untitled, refusal)}
      actions={
        <>
          <Button size="sm" variant="ghost" disabled={unsavedCount === 0 || saving} onClick={handleDiscard}>
            <RotateCcw aria-hidden="true" />
            Discard
          </Button>
          <Button size="sm" disabled={unsavedCount === 0 || untitled || saving} onClick={() => void handleSave()}>
            Save
          </Button>
        </>
      }
    >
      <DataTable source={source} columns={columns} getRowId={getSectionId} aria-label="Proposal sections" features={features} />
    </DataTableFrame>
  );
}
