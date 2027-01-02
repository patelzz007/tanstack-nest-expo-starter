// The showcase's datasets on the server (#51, the owner's decision that sorting, filtering and search always run on the
// server): the wire shapes of the admin showcase's seeded datasets, which the API serves through the grid protocol. A
// row travels as plain JSON; each dataset's own row schema is in `@repo/contracts/showcase`, where a client reads the
// rows it receives. The column hints, key figures and workbook are presentation data the API stores and never reads,
// so they travel as JSON too and the client parses them with the kit's schemas.
import { z } from "zod";

import { GridFieldSchema, GridMatchSchema, GridPageSchema, GridQuerySchema } from "./grid.js";

/** The longest id of a dataset. */
const MAX_DATASET_ID_LENGTH = 64;
/** The longest id of a row. */
const MAX_ROW_ID_LENGTH = 128;
/** The most fields one change may set. */
export const SHOWCASE_MAX_CHANGED_FIELDS = 32;
/** The longest text a change may set. */
export const SHOWCASE_MAX_TEXT_LENGTH = 1000;
/** The most fields an added row may give. */
export const SHOWCASE_MAX_FIELDS_OF_ROW = 128;

/** A dataset's id: lower-case words joined by hyphens, such as `invoice-manager`. */
export const ShowcaseDatasetIdSchema = z
  .string()
  .min(1)
  .max(MAX_DATASET_ID_LENGTH)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u, { error: "A dataset id is lower-case words joined by hyphens" });
export type ShowcaseDatasetId = z.infer<typeof ShowcaseDatasetIdSchema>;

/** The address of a dataset. */
export const ShowcaseDatasetParamsSchema = z.strictObject({ id: ShowcaseDatasetIdSchema });

/** The address of one row of a dataset. */
export const ShowcaseRowParamsSchema = z.strictObject({
  id: ShowcaseDatasetIdSchema,
  rowId: z.string().min(1).max(MAX_ROW_ID_LENGTH),
});

/** A row as the wire carries it: any JSON object. A client parses it with its dataset's row schema. */
export const ShowcaseRowSchema = z.record(z.string(), z.json());
export type ShowcaseRow = z.infer<typeof ShowcaseRowSchema>;

/**
 * What a field of a dataset holds. An instant is epoch milliseconds, a date the text of a calendar day (`YYYY-MM-DD`),
 * and a multi field a list of texts, such as a row's tags: a filter asks whether it holds one of some values.
 */
export const ShowcaseFieldKindSchema = z.enum(["text", "number", "instant", "boolean", "date", "multi"]);
export type ShowcaseFieldKind = z.infer<typeof ShowcaseFieldKindSchema>;

/** One field of a dataset's allow-list, and what a grid may do with it. Every field of the list can be filtered. */
/** How a number field is aggregated: as a number, or as money in whole minor units of one ISO 4217 currency. */
export const ShowcaseMeasureSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("number") }),
  z.strictObject({ kind: z.literal("money"), currency: z.string().regex(/^[A-Z]{3}$/u) }),
]);
export type ShowcaseMeasure = z.infer<typeof ShowcaseMeasureSchema>;

export const ShowcaseFieldSchema = z.strictObject({
  name: GridFieldSchema,
  kind: ShowcaseFieldKindSchema,
  /** Whether a row may lack a value. */
  nullable: z.boolean(),
  sortable: z.boolean(),
  /** Whether the global search looks in it. Text fields only. */
  searchable: z.boolean(),
  /** Whether its values can be counted. */
  facetable: z.boolean(),
  /** Whether a change may set it. */
  editable: z.boolean(),
  /** The only values a text field takes, when it is a choice, such as a status; otherwise `null`. */
  options: z.array(z.string().max(SHOWCASE_MAX_TEXT_LENGTH)).max(1000).nullable(),
  /** Whether a grid may group the rows by it (analytics). */
  groupable: z.boolean(),
  /**
   * How a grid may aggregate it (analytics), on a number field only: as a number, or as money in whole minor units of
   * one currency. `null` when it cannot be aggregated.
   */
  measure: ShowcaseMeasureSchema.nullable(),
});
export type ShowcaseField = z.infer<typeof ShowcaseFieldSchema>;

/** Which scenario of the showcase a dataset serves. */
export const ShowcaseScenarioSchema = z.strictObject({
  id: z.string().min(1),
  number: z.string().min(1),
  title: z.string().min(1),
  catalogue: z.enum(["advanced", "extra", "free", "example"]),
  entry: z.enum(["DataTable", "Spreadsheet"]),
  preset: z.string().min(1),
});
export type ShowcaseScenario = z.infer<typeof ShowcaseScenarioSchema>;

/** A dataset without its rows: its allow-list, how many rows it holds, and the presentation data a demo needs. */
export const ShowcaseDatasetMetaSchema = z.strictObject({
  id: ShowcaseDatasetIdSchema,
  scenario: ShowcaseScenarioSchema,
  /** The field that no two rows share. */
  rowId: GridFieldSchema,
  /** How many rows it holds now. */
  total: z.number().int().min(0),
  fields: z.array(ShowcaseFieldSchema),
  /** The column hints: renderer, format and aggregation per column, as the showcase wrote them. */
  columns: z.array(z.json()),
  /** The key figures of the whole dataset, worked out when it was made. */
  kpis: z.array(z.json()),
  /** A spreadsheet scenario's workbook, as the formula engine takes it, or `null`. */
  workbook: z.json(),
});
export type ShowcaseDatasetMeta = z.infer<typeof ShowcaseDatasetMetaSchema>;

/** A value a change may set. */
export const ShowcaseCellValueSchema = z.union([
  z.string().max(SHOWCASE_MAX_TEXT_LENGTH),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);
export type ShowcaseCellValue = z.infer<typeof ShowcaseCellValueSchema>;

/** The most texts a list field may be given. */
export const SHOWCASE_MAX_LIST_ITEMS = 64;

/** A value an added or changed row may hold: one value, or the texts of a list field (its tags, say). */
export const ShowcaseNewValueSchema = z.union([
  ShowcaseCellValueSchema,
  z.array(z.string().max(SHOWCASE_MAX_TEXT_LENGTH)).max(SHOWCASE_MAX_LIST_ITEMS),
]);
export type ShowcaseNewValue = z.infer<typeof ShowcaseNewValueSchema>;

/**
 * A change of one row: the fields to set (a list field to its texts), and the version the editor saw. A version that is no longer the row's is a
 * conflict; `null` sets the fields whatever the version (the last write wins).
 */
export const ShowcaseRowChangeSchema = z.strictObject({
  changes: z
    .record(GridFieldSchema, ShowcaseNewValueSchema)
    .refine((changes: Record<string, ShowcaseNewValue>): boolean => Object.keys(changes).length > 0, {
      error: "Change at least one field",
    })
    .refine((changes: Record<string, ShowcaseNewValue>): boolean => Object.keys(changes).length <= SHOWCASE_MAX_CHANGED_FIELDS, {
      error: `Change at most ${String(SHOWCASE_MAX_CHANGED_FIELDS)} fields at once`,
    }),
  version: z.number().int().min(1).nullable(),
});
export type ShowcaseRowChange = z.infer<typeof ShowcaseRowChangeSchema>;

/**
 * Where an added row or a copy goes: right after the row with this id, first when `null`, last when left out. In a
 * dataset with a manual order it is a place in that order, every row numbered again as a move numbers them.
 */
export const ShowcaseRowPlaceSchema = z.string().min(1).max(MAX_ROW_ID_LENGTH).nullable().optional();

/** A copy of a row: the fields set on the copy, such as its name and status, and where it goes (last by default). */
export const ShowcaseRowCopySchema = z.strictObject({
  changes: ShowcaseRowChangeSchema.shape.changes,
  afterRowId: ShowcaseRowPlaceSchema,
});
export type ShowcaseRowCopy = z.infer<typeof ShowcaseRowCopySchema>;

/** How a change ended: the row's new version. Never the row: the grid reads it again (CQRS). */
export const ShowcaseRowVersionSchema = z.strictObject({
  rowId: z.string().min(1).max(MAX_ROW_ID_LENGTH),
  version: z.number().int().min(1),
});
export type ShowcaseRowVersion = z.infer<typeof ShowcaseRowVersionSchema>;

/**
 * A row to add: the values of its fields, and where it goes (last by default). The server makes its id; a field left
 * out is empty (a list field an empty list), and a field that cannot be empty must be given.
 */
export const ShowcaseRowAddSchema = z.strictObject({
  values: z
    .record(GridFieldSchema, ShowcaseNewValueSchema)
    .refine((values: Record<string, ShowcaseNewValue>): boolean => Object.keys(values).length <= SHOWCASE_MAX_FIELDS_OF_ROW, {
      error: `Give at most ${String(SHOWCASE_MAX_FIELDS_OF_ROW)} fields`,
    }),
  afterRowId: ShowcaseRowPlaceSchema,
});
export type ShowcaseRowAdd = z.infer<typeof ShowcaseRowAddSchema>;

/**
 * The version the remover saw, in the address: `?version=3`. A version that is no longer the row's is a conflict;
 * without one the row goes whatever its version.
 */
export const ShowcaseRowRemoveQuerySchema = z.strictObject({
  version: z.coerce.number<number>().int().min(1).optional(),
});
export type ShowcaseRowRemoveQuery = z.infer<typeof ShowcaseRowRemoveQuerySchema>;

/**
 * A move of a row in a dataset's manual order: just before the row `beforeRowId`, or last when it is `null`, if the
 * moved row is still at the version the mover saw (`null`: whatever its version).
 */
export const ShowcaseRowMoveSchema = z.strictObject({
  beforeRowId: z.string().min(1).max(MAX_ROW_ID_LENGTH).nullable(),
  version: z.number().int().min(1).nullable(),
});
export type ShowcaseRowMove = z.infer<typeof ShowcaseRowMoveSchema>;

/** How a removal ended: the id of the row that went. */
export const ShowcaseRowRemovedSchema = z.strictObject({ rowId: z.string().min(1).max(MAX_ROW_ID_LENGTH) });
export type ShowcaseRowRemoved = z.infer<typeof ShowcaseRowRemovedSchema>;

/**
 * A change of every row a grid's filter and search match ("all matching", not only the page): the same fields set on
 * each. Nothing changes unless every field is accepted.
 */
export const ShowcaseRowsChangeSchema = z.strictObject({
  match: GridMatchSchema,
  changes: ShowcaseRowChangeSchema.shape.changes,
  /**
   * The rows the person confirmed, when they confirmed a number: the match of what they picked (the change's `match`
   * may narrow it further) and how many rows it found. A server that finds another number now changes nothing and
   * answers a conflict.
   */
  confirmed: z.strictObject({ match: GridMatchSchema, count: z.number().int().min(0) }).optional(),
});
export type ShowcaseRowsChange = z.infer<typeof ShowcaseRowsChangeSchema>;

/** How a change of the matching rows ended: how many rows it changed. */
export const ShowcaseRowsChangedSchema = z.strictObject({ changed: z.number().int().min(0) });
export type ShowcaseRowsChanged = z.infer<typeof ShowcaseRowsChangedSchema>;

/** The most sites one booking names, or leaves out of "all matching". */
export const SHOWCASE_MAX_BOOKED_SITES = 1000;
/** The most visits one release names. */
export const SHOWCASE_MAX_RELEASED_VISITS = 10_000;

/**
 * The sites a booking acts on: picked ones by id, or every site a grid's filter and search match but the excluded
 * ones, with `count`, the number of sites the person confirmed. A count that no longer matches is a conflict.
 */
export const ShowcaseVisitTargetSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rows"),
    rowIds: z.array(z.string().min(1).max(MAX_ROW_ID_LENGTH)).max(SHOWCASE_MAX_BOOKED_SITES),
  }),
  z.strictObject({
    kind: z.literal("all-matching"),
    match: GridMatchSchema,
    excludedRowIds: z.array(z.string().min(1).max(MAX_ROW_ID_LENGTH)).max(SHOWCASE_MAX_BOOKED_SITES),
    count: z.int().min(0),
  }),
]);
export type ShowcaseVisitTarget = z.infer<typeof ShowcaseVisitTargetSchema>;

/** A booking: every visit still to book on the target's sites becomes booked. */
export const ShowcaseVisitBookingSchema = z.strictObject({ target: ShowcaseVisitTargetSchema });
export type ShowcaseVisitBooking = z.infer<typeof ShowcaseVisitBookingSchema>;

/** One visit: its site and its day. */
export const ShowcaseVisitSchema = z.strictObject({ rowId: z.string().min(1).max(MAX_ROW_ID_LENGTH), day: z.iso.date() });
export type ShowcaseVisit = z.infer<typeof ShowcaseVisitSchema>;

/** The visits a booking booked, for an Undo to release. */
export const ShowcaseVisitsBookedSchema = z.strictObject({ visits: z.array(ShowcaseVisitSchema) });
export type ShowcaseVisitsBooked = z.infer<typeof ShowcaseVisitsBookedSchema>;

/** A release (a booking's Undo): each named visit that is still booked is to book again. */
export const ShowcaseVisitReleaseSchema = z.strictObject({
  visits: z.array(ShowcaseVisitSchema).max(SHOWCASE_MAX_RELEASED_VISITS),
});
export type ShowcaseVisitRelease = z.infer<typeof ShowcaseVisitReleaseSchema>;

/** How a release ended: how many visits are to book again. */
export const ShowcaseVisitsReleasedSchema = z.strictObject({ released: z.int().min(0) });
export type ShowcaseVisitsReleased = z.infer<typeof ShowcaseVisitsReleasedSchema>;

/** A tick of a job queue: the jobs it moved on, started or finished, each with its new version. */
export const ShowcaseJobsAdvancedSchema = z.strictObject({ jobs: z.array(ShowcaseRowVersionSchema) });
export type ShowcaseJobsAdvanced = z.infer<typeof ShowcaseJobsAdvancedSchema>;

/** The longest id of a workbook's sheet. */
const MAX_SHEET_ID_LENGTH = 64;
/** The most cells one save of a sheet may change. */
export const SHOWCASE_MAX_CHANGED_CELLS = 5000;

/** The address of one sheet of a dataset's workbook (#51, D22). */
export const ShowcaseSheetParamsSchema = z.strictObject({
  id: ShowcaseDatasetIdSchema,
  sheetId: z.string().min(1).max(MAX_SHEET_ID_LENGTH),
});
export type ShowcaseSheetParams = z.infer<typeof ShowcaseSheetParamsSchema>;

/**
 * One cell a save of a sheet sets: its row, its column, and what it holds now. A text that starts with `=` is a
 * formula, stored as typed; empty is `null`.
 */
export const ShowcaseCellChangeSchema = z.strictObject({
  rowId: z.string().min(1).max(MAX_ROW_ID_LENGTH),
  columnId: z.string().min(1).max(MAX_ROW_ID_LENGTH),
  value: ShowcaseCellValueSchema,
});
export type ShowcaseCellChange = z.infer<typeof ShowcaseCellChangeSchema>;

/** The cells one save of a sheet sets. */
export const ShowcaseCellsChangeSchema = z.strictObject({
  changes: z.array(ShowcaseCellChangeSchema).min(1).max(SHOWCASE_MAX_CHANGED_CELLS),
});
export type ShowcaseCellsChange = z.infer<typeof ShowcaseCellsChangeSchema>;

/** How many cells a save changed: a cell set to what it held already does not count. */
export const ShowcaseCellsChangedSchema = z.strictObject({ changed: z.int().min(0) });
export type ShowcaseCellsChanged = z.infer<typeof ShowcaseCellsChangedSchema>;

/** The longest text an import preview reads. */
export const SHOWCASE_MAX_IMPORT_TEXT_LENGTH = 100_000;
/** The most columns an import preview maps. */
export const SHOWCASE_MAX_IMPORT_COLUMNS = 64;

/**
 * What a preview of an import reads (#51, D21): the pasted text (its first line the headings) and, for each column,
 * the field it fills or `null` to skip it. Without a mapping the API maps each heading that names a field the row may
 * set. `query` is the grid's, for the page of lines to show. Nothing is stored.
 */
export const ShowcaseImportPreviewRequestSchema = z.strictObject({
  text: z.string().max(SHOWCASE_MAX_IMPORT_TEXT_LENGTH),
  mapping: z.array(GridFieldSchema.nullable()).max(SHOWCASE_MAX_IMPORT_COLUMNS).nullable(),
  query: GridQuerySchema,
});
export type ShowcaseImportPreviewRequest = z.infer<typeof ShowcaseImportPreviewRequestSchema>;

/** One pasted line as the API read it: where it stands, its cells, and why it will not import, or `null` when it will. */
export const ShowcaseImportLineSchema = z.strictObject({
  id: z.string().min(1).max(MAX_ROW_ID_LENGTH),
  line: z.int().min(1),
  cells: z.array(z.string()),
  problem: z.strictObject({ field: z.string(), message: z.string() }).nullable(),
});
export type ShowcaseImportLine = z.infer<typeof ShowcaseImportLineSchema>;

/**
 * A preview of an import: the headings, the mapping it read the lines under, how many lines there are and will import,
 * the values of each line that will import (in order, for the import to add), and the page of lines the query asked for.
 */
export const ShowcaseImportPreviewSchema = z.strictObject({
  headings: z.array(z.string()).max(SHOWCASE_MAX_IMPORT_COLUMNS),
  mapping: z.array(z.string().nullable()).max(SHOWCASE_MAX_IMPORT_COLUMNS),
  lineCount: z.int().min(0),
  ready: z.array(z.record(z.string(), ShowcaseNewValueSchema)),
  page: GridPageSchema(ShowcaseImportLineSchema),
});
export type ShowcaseImportPreview = z.infer<typeof ShowcaseImportPreviewSchema>;

/** The windows a service-level objective's level may be measured over. */
export const ShowcaseSloWindowSchema = z.enum(["7d", "28d", "30d", "90d"]);
export type ShowcaseSloWindow = z.infer<typeof ShowcaseSloWindowSchema>;

/** The lowest objective a what-if may set, in percent. */
export const SHOWCASE_SLO_MIN_OBJECTIVE = 90;

/**
 * A what-if over a dataset of service-level objectives (#51, D4), in the address of a page or an analytics read
 * (`?objective=99.9&window=28d`): one objective, one window, or both, set for every SLO. The API works each SLO's
 * level, budget left and state out again under it before it filters, sorts, counts or aggregates, and stores nothing;
 * a part left out keeps each SLO's own. An objective is at least 90 % and short of 100 % (a 100 % SLO has no budget).
 * Only a dataset of SLOs takes one: on any other it is invalid input.
 */
export const ShowcaseSloWhatIfSchema = z
  .strictObject({
    objective: z.coerce.number<number>().min(SHOWCASE_SLO_MIN_OBJECTIVE).lt(100).optional(),
    window: ShowcaseSloWindowSchema.optional(),
  })
  .prefault({});
export type ShowcaseSloWhatIf = z.output<typeof ShowcaseSloWhatIfSchema>;
