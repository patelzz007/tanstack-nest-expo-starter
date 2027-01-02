// The server endpoints of the data grids (#51, answers 33 and 34): the todos as the reference grid, and generated
// records for the million-row test. They are not part of `contract`, as the admin endpoints are not: an app adds them
// to its client and its proxy when it shows a grid.
import { z } from "zod";

import { type ContractTree, defineDownload, defineHttp } from "./endpoint.js";
import { item } from "./envelope.js";
import { GridAnalyticsRequestSchema, GridAnalyticsResultSchema } from "./grid-analytics.js";
import {
  GridBulkOutcomeSchema,
  GridExportRequestSchema,
  GridFacetRequestSchema,
  GridFileExportRequestSchema,
  GRID_EXPORT_MEDIA_TYPES,
  GridFacetsSchema,
  GridPageSchema,
  GridQuerySchema,
  GridTreeQuerySchema,
  GridSelectionScopeSchema,
} from "./grid.js";
import {
  ShowcaseDatasetMetaSchema,
  ShowcaseCellsChangedSchema,
  ShowcaseCellsChangeSchema,
  ShowcaseDatasetParamsSchema,
  ShowcaseSheetParamsSchema,
  ShowcaseImportPreviewRequestSchema,
  ShowcaseImportPreviewSchema,
  ShowcaseJobsAdvancedSchema,
  ShowcaseRowAddSchema,
  ShowcaseRowChangeSchema,
  ShowcaseRowCopySchema,
  ShowcaseRowMoveSchema,
  ShowcaseRowParamsSchema,
  ShowcaseRowRemovedSchema,
  ShowcaseRowRemoveQuerySchema,
  ShowcaseRowsChangedSchema,
  ShowcaseRowsChangeSchema,
  ShowcaseRowSchema,
  ShowcaseRowVersionSchema,
  ShowcaseSloWhatIfSchema,
  ShowcaseVisitBookingSchema,
  ShowcaseVisitReleaseSchema,
  ShowcaseVisitsBookedSchema,
  ShowcaseVisitsReleasedSchema,
} from "./showcase-datasets.js";
import { EpochMsSchema, TodoIdSchema, TodoSchema } from "./todos.js";

/** What a bulk change of todos may set. Completing or reopening many at once is the one a list needs. */
export const TodoBulkChangesSchema = z.strictObject({ done: z.boolean() });
export type TodoBulkChanges = z.infer<typeof TodoBulkChangesSchema>;

/** Changes the todos of a selection. */
export const TodoBulkUpdateSchema = z.strictObject({
  selection: GridSelectionScopeSchema(TodoIdSchema),
  changes: TodoBulkChangesSchema,
});
export type TodoBulkUpdate = z.infer<typeof TodoBulkUpdateSchema>;

/** Moves the todos of a selection to the trash. */
export const TodoBulkRemoveSchema = z.strictObject({ selection: GridSelectionScopeSchema(TodoIdSchema) });
export type TodoBulkRemove = z.infer<typeof TodoBulkRemoveSchema>;

/** How many generated records there are. */
export const GENERATED_RECORD_COUNT = 1_000_000;

export const GeneratedRegionSchema = z.enum(["APAC", "EMEA", "NA", "LATAM"]);
export const GeneratedStatusSchema = z.enum(["ACTIVE", "PAUSED", "CLOSED"]);

/**
 * One generated record. Every value comes from a seeded generator, so the same index always gives the same record;
 * none of them is about a real person or company. `amount` is in minor units; `score` is empty on some records.
 */
export const GeneratedRecordSchema = z.object({
  id: z.string().regex(/^GR-\d{7}$/u),
  index: z.number().int().nonnegative(),
  name: z.string().min(1).max(100),
  region: GeneratedRegionSchema,
  status: GeneratedStatusSchema,
  amount: z.number().int().nonnegative(),
  quantity: z.number().int().positive(),
  score: z.number().min(0).max(100).nullable(),
  active: z.boolean(),
  createdAt: EpochMsSchema,
});
export type GeneratedRecord = z.infer<typeof GeneratedRecordSchema>;

/**
 * The grid endpoints. Reads use QUERY, so the query travels in the body (ADR-0007). A bulk change is a POST with an
 * idempotency key, answered with its outcome rather than with rows.
 */
export const gridContract = {
  todoGrid: {
    /** One page of the todos a grid query asks for. */
    page: defineHttp({
      method: "QUERY",
      path: "/todos/grid",
      input: { body: GridQuerySchema },
      output: item(GridPageSchema(TodoSchema)),
      queueable: false,
    }),
    /** The values of some columns among the matching todos, with their counts. */
    facets: defineHttp({
      method: "QUERY",
      path: "/todos/grid/facets",
      input: { body: GridFacetRequestSchema },
      output: item(GridFacetsSchema),
      queueable: false,
    }),
    /**
     * The todos' analytics (#51): a grouped view with its counts and open groups' records, or a pivot, computed on the
     * server. Its path is the list's, beside `/todos/search`, so any grid of todos can ask.
     */
    analytics: defineHttp({
      method: "QUERY",
      path: "/todos/analytics",
      input: { body: GridAnalyticsRequestSchema },
      output: item(GridAnalyticsResultSchema(TodoSchema)),
      queueable: false,
    }),
    /** Every matching todo, as a CSV file. */
    export: defineDownload({
      method: "QUERY",
      path: "/todos/grid/export",
      input: { body: GridExportRequestSchema },
      mediaType: "text/csv",
      fileName: "todos.csv",
    }),
    /** Changes the selected todos, all of them or none. */
    update: defineHttp({
      method: "POST",
      path: "/todos/grid/update",
      input: { body: TodoBulkUpdateSchema },
      output: item(GridBulkOutcomeSchema),
      queueable: false,
    }),
    /** Moves the selected todos to the trash, all of them or none. */
    remove: defineHttp({
      method: "POST",
      path: "/todos/grid/remove",
      input: { body: TodoBulkRemoveSchema },
      output: item(GridBulkOutcomeSchema),
      queueable: false,
    }),
  },
  showcaseDatasets: {
    /** A dataset's allow-list, row count and presentation data. An unknown dataset is NOT_FOUND. */
    meta: defineHttp({
      method: "GET",
      path: "/showcase-datasets/:id",
      input: { params: ShowcaseDatasetParamsSchema },
      output: item(ShowcaseDatasetMetaSchema),
      queueable: false,
    }),
    /**
     * One page of the dataset's rows that a grid query asks for: of a tree, the top level or the rows under `parentId`.
     * A dataset of SLOs takes a what-if in the address, which its rows are read under.
     */
    page: defineHttp({
      method: "QUERY",
      path: "/showcase-datasets/:id",
      input: { params: ShowcaseDatasetParamsSchema, query: ShowcaseSloWhatIfSchema, body: GridTreeQuerySchema },
      output: item(GridPageSchema(ShowcaseRowSchema)),
      queueable: false,
    }),
    /** The values of some columns among the matching rows, with their counts. */
    facets: defineHttp({
      method: "QUERY",
      path: "/showcase-datasets/:id/facets",
      input: { params: ShowcaseDatasetParamsSchema, body: GridFacetRequestSchema },
      output: item(GridFacetsSchema),
      queueable: false,
    }),
    /**
     * The dataset's analytics: a grouped view with its aggregates and the open groups' rows, or a pivot, computed in the
     * API over the fields its allow-list marks groupable or measured. A dataset of SLOs takes a what-if in the address.
     */
    analytics: defineHttp({
      method: "QUERY",
      path: "/showcase-datasets/:id/analytics",
      input: { params: ShowcaseDatasetParamsSchema, query: ShowcaseSloWhatIfSchema, body: GridAnalyticsRequestSchema },
      output: item(GridAnalyticsResultSchema(ShowcaseRowSchema)),
      queueable: false,
    }),
    /**
     * A preview of pasted lines for the dataset (#51, D21): each line read, mapped and checked against the rules an
     * added row keeps, with the values of those that will import. Nothing is stored until they are added.
     */
    importPreview: defineHttp({
      method: "QUERY",
      path: "/showcase-datasets/:id/import/preview",
      input: { params: ShowcaseDatasetParamsSchema, body: ShowcaseImportPreviewRequestSchema },
      output: item(ShowcaseImportPreviewSchema),
      queueable: false,
    }),
    /**
     * One sheet of the dataset's workbook as rows (#51, D22): a row per sheet row, in the sheet's order, with each
     * column's cell as the person typed it (a formula as its text). The query pages them; a sheet names its rows by
     * position, so it is never sorted or filtered.
     */
    workbookSheet: defineHttp({
      method: "QUERY",
      path: "/showcase-datasets/:id/workbook/:sheetId",
      input: { params: ShowcaseSheetParamsSchema, body: GridQuerySchema },
      output: item(GridPageSchema(ShowcaseRowSchema)),
      queueable: false,
    }),
    /** Sets cells of one sheet of the dataset's workbook. Held in the API's memory until it restarts. */
    changeCells: defineHttp({
      method: "PATCH",
      path: "/showcase-datasets/:id/workbook/:sheetId/cells",
      input: { params: ShowcaseSheetParamsSchema, body: ShowcaseCellsChangeSchema },
      output: item(ShowcaseCellsChangedSchema),
      queueable: false,
    }),
    /** Every matching row, as a CSV file, an Excel workbook or a PDF, as `format` asks. */
    export: defineDownload({
      method: "QUERY",
      path: "/showcase-datasets/:id/export",
      input: { params: ShowcaseDatasetParamsSchema, body: GridFileExportRequestSchema },
      mediaType: GRID_EXPORT_MEDIA_TYPES.csv,
      otherMediaTypes: [GRID_EXPORT_MEDIA_TYPES.xlsx, GRID_EXPORT_MEDIA_TYPES.pdf],
      fileName: "dataset.csv",
    }),
    /** Changes some fields of one row. Held in the API's memory until it restarts. */
    changeRow: defineHttp({
      method: "PATCH",
      path: "/showcase-datasets/:id/rows/:rowId",
      input: { params: ShowcaseRowParamsSchema, body: ShowcaseRowChangeSchema },
      output: item(ShowcaseRowVersionSchema),
      queueable: false,
    }),
    /** Adds a row, with an id the API makes. Held in the API's memory until it restarts. */
    addRow: defineHttp({
      method: "POST",
      path: "/showcase-datasets/:id/rows",
      input: { params: ShowcaseDatasetParamsSchema, body: ShowcaseRowAddSchema },
      output: item(ShowcaseRowVersionSchema),
      queueable: false,
    }),
    /** Removes one row, if it is still at the version the remover saw. Held in memory until the API restarts. */
    removeRow: defineHttp({
      method: "DELETE",
      path: "/showcase-datasets/:id/rows/:rowId",
      input: { params: ShowcaseRowParamsSchema, query: ShowcaseRowRemoveQuerySchema },
      output: item(ShowcaseRowRemovedSchema),
      queueable: false,
    }),
    /**
     * Adds a copy of one row, every stored field copied, with some fields set on the copy (any listed field but the
     * id). The API makes the copy's id. Held in memory until the API restarts.
     */
    copyRow: defineHttp({
      method: "POST",
      path: "/showcase-datasets/:id/rows/:rowId/copy",
      input: { params: ShowcaseRowParamsSchema, body: ShowcaseRowCopySchema },
      output: item(ShowcaseRowVersionSchema),
      queueable: false,
    }),
    /** Puts a removed row back where it stood, every field as it was: a removal's Undo. */
    restoreRow: defineHttp({
      method: "POST",
      path: "/showcase-datasets/:id/rows/:rowId/restore",
      input: { params: ShowcaseRowParamsSchema },
      output: item(ShowcaseRowVersionSchema),
      queueable: false,
    }),
    /**
     * Moves one row in a dataset's manual order, before another or last; the API numbers every place again. Answers
     * the moved row's version. Held in memory until the API restarts.
     */
    moveRow: defineHttp({
      method: "POST",
      path: "/showcase-datasets/:id/rows/:rowId/move",
      input: { params: ShowcaseRowParamsSchema, body: ShowcaseRowMoveSchema },
      output: item(ShowcaseRowVersionSchema),
      queueable: false,
    }),
    /** Sets the same fields on every row a filter and search match. Held in memory until the API restarts. */
    changeMatching: defineHttp({
      method: "PATCH",
      path: "/showcase-datasets/:id/rows",
      input: { params: ShowcaseDatasetParamsSchema, body: ShowcaseRowsChangeSchema },
      output: item(ShowcaseRowsChangedSchema),
      queueable: false,
    }),
    /**
     * Books every visit still to book on a target's sites, and works each site's coverage and counts out again (a
     * dataset of visits only). Answers the visits it booked. Held in memory until the API restarts.
     */
    bookVisits: defineHttp({
      method: "POST",
      path: "/showcase-datasets/:id/visits/book",
      input: { params: ShowcaseDatasetParamsSchema, body: ShowcaseVisitBookingSchema },
      output: item(ShowcaseVisitsBookedSchema),
      queueable: false,
    }),
    /** Puts booked visits back to book (a booking's Undo), and works the coverage and counts out again. */
    releaseVisits: defineHttp({
      method: "POST",
      path: "/showcase-datasets/:id/visits/release",
      input: { params: ShowcaseDatasetParamsSchema, body: ShowcaseVisitReleaseSchema },
      output: item(ShowcaseVisitsReleasedSchema),
      queueable: false,
    }),
    /**
     * One tick of a job queue (a dataset of jobs only): each running job moves on, finishing at 100, and the first
     * queued job starts when none was running. Answers the jobs it changed. Held in memory until the API restarts.
     */
    advanceJobs: defineHttp({
      method: "POST",
      path: "/showcase-datasets/:id/jobs/advance",
      input: { params: ShowcaseDatasetParamsSchema },
      output: item(ShowcaseJobsAdvancedSchema),
      queueable: false,
    }),
    /** Puts a failed job back in its queue from the start. Answers the job's version. */
    retryJob: defineHttp({
      method: "POST",
      path: "/showcase-datasets/:id/jobs/:rowId/retry",
      input: { params: ShowcaseRowParamsSchema },
      output: item(ShowcaseRowVersionSchema),
      queueable: false,
    }),
  },
  generatedRecords: {
    /** One page of the generated records. Only an API started with GRID_FIXTURES_ENABLED serves it. */
    page: defineHttp({
      method: "QUERY",
      path: "/grid-fixtures/records",
      input: { body: GridQuerySchema },
      output: item(GridPageSchema(GeneratedRecordSchema)),
      queueable: false,
    }),
  },
} satisfies ContractTree;
