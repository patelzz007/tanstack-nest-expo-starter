import { Controller, Inject, type StreamableFile, UseInterceptors } from "@nestjs/common";
import { CommandBus, QueryBus } from "@nestjs/cqrs";
import {
  type EndpointRequestInput,
  type GridAnalyticsResult,
  type GridFacets,
  type GridPage,
  gridContract,
  type ShowcaseCellsChanged,
  type ShowcaseDatasetMeta,
  type ShowcaseImportPreview,
  type ShowcaseJobsAdvanced,
  type ShowcaseRow,
  type ShowcaseRowRemoved,
  type ShowcaseRowsChanged,
  type ShowcaseRowVersion,
  type ShowcaseSloWhatIf,
  type ShowcaseVisitsBooked,
  type ShowcaseVisitsReleased,
} from "@repo/contracts";

import { DownloadHandler, downloadOf } from "../../../../platform/contract/download-handler.decorator.js";
import { HttpHandler } from "../../../../platform/contract/http-handler.decorator.js";
import { AddDatasetRowCommand } from "../../application/commands/add-dataset-row.js";
import { AdvanceJobsCommand } from "../../application/commands/advance-jobs.js";
import { BookVisitsCommand } from "../../application/commands/book-visits.js";
import { ChangeDatasetRowCommand } from "../../application/commands/change-dataset-row.js";
import { ChangeMatchingRowsCommand } from "../../application/commands/change-matching-rows.js";
import { ChangeWorkbookCellsCommand } from "../../application/commands/change-workbook-cells.js";
import { CopyDatasetRowCommand } from "../../application/commands/copy-dataset-row.js";
import { MoveDatasetRowCommand } from "../../application/commands/move-dataset-row.js";
import { ReleaseVisitsCommand } from "../../application/commands/release-visits.js";
import { RemoveDatasetRowCommand } from "../../application/commands/remove-dataset-row.js";
import { RestoreDatasetRowCommand } from "../../application/commands/restore-dataset-row.js";
import { RetryJobCommand } from "../../application/commands/retry-job.js";
import type { DatasetExportFile } from "../../application/ports/showcase-datasets.js";
import { AnalyseDatasetQuery } from "../../application/queries/analyse-dataset.js";
import { CountDatasetFacetsQuery } from "../../application/queries/count-dataset-facets.js";
import { ExportDatasetQuery } from "../../application/queries/export-dataset.js";
import { GetDatasetMetaQuery } from "../../application/queries/get-dataset-meta.js";
import { PreviewImportQuery } from "../../application/queries/preview-import.js";
import { ReadDatasetPageQuery } from "../../application/queries/read-dataset-page.js";
import { ReadWorkbookSheetQuery } from "../../application/queries/read-workbook-sheet.js";
import type { SloWhatIf } from "../../domain/slo-measure.js";
import { ShowcaseDatasetErrorsInterceptor } from "./showcase-dataset-errors.interceptor.js";

const { showcaseDatasets } = gridContract;
type Datasets = typeof showcaseDatasets;

/** The what-if of an address, each part left out kept as each SLO's own. */
function sloWhatIfOf({ objective, window }: ShowcaseSloWhatIf): SloWhatIf {
  return { objective: objective ?? null, window: window ?? null };
}

/**
 * The showcase datasets' endpoints of the contract (#51): the grid protocol over each dataset (a page, the facets, the
 * export), its description, and the writes: a row changed, added or removed, and a change of all matching rows. Each sends one query or command; the contract validates and
 * encodes, so an unknown dataset is a 404 and an unknown field a typed validation error.
 */
@Controller()
@UseInterceptors(new ShowcaseDatasetErrorsInterceptor())
export class ShowcaseDatasetsController {
  public constructor(
    @Inject(CommandBus) private readonly commands: CommandBus,
    @Inject(QueryBus) private readonly queries: QueryBus,
  ) {}

  /** The dataset's allow-list, row count and presentation data. */
  @HttpHandler(showcaseDatasets.meta)
  public meta({ params }: EndpointRequestInput<Datasets["meta"]>): Promise<ShowcaseDatasetMeta> {
    return this.queries.execute(new GetDatasetMetaQuery(params.id));
  }

  /** One page of the rows a grid query asks for, of a set of SLOs under the what-if in the address. */
  @HttpHandler(showcaseDatasets.page)
  public page({ params, query, body }: EndpointRequestInput<Datasets["page"]>): Promise<GridPage<ShowcaseRow>> {
    return this.queries.execute(new ReadDatasetPageQuery(params.id, body, sloWhatIfOf(query)));
  }

  /** How often each value of some columns occurs among the matching rows. */
  @HttpHandler(showcaseDatasets.facets)
  public facets({ params, body }: EndpointRequestInput<Datasets["facets"]>): Promise<GridFacets> {
    return this.queries.execute(new CountDatasetFacetsQuery(params.id, body));
  }

  /** The matching rows grouped and aggregated, with the rows of the open groups, or pivoted. */
  @HttpHandler(showcaseDatasets.analytics)
  public analytics({
    params,
    query,
    body,
  }: EndpointRequestInput<Datasets["analytics"]>): Promise<GridAnalyticsResult<ShowcaseRow>> {
    return this.queries.execute(new AnalyseDatasetQuery(params.id, body, sloWhatIfOf(query)));
  }

  /** A preview of pasted lines: each read, mapped and checked as an added row would be. Nothing is stored. */
  @HttpHandler(showcaseDatasets.importPreview)
  public importPreview({ params, body }: EndpointRequestInput<Datasets["importPreview"]>): Promise<ShowcaseImportPreview> {
    return this.queries.execute(new PreviewImportQuery(params.id, body.text, body.mapping, body.query));
  }

  /** One page of a workbook sheet's rows, in the sheet's order. */
  @HttpHandler(showcaseDatasets.workbookSheet)
  public workbookSheet({ params, body }: EndpointRequestInput<Datasets["workbookSheet"]>): Promise<GridPage<ShowcaseRow>> {
    return this.queries.execute(new ReadWorkbookSheetQuery(params.id, params.sheetId, body));
  }

  /** Sets cells of a workbook's sheet. */
  @HttpHandler(showcaseDatasets.changeCells)
  public changeCells({ params, body }: EndpointRequestInput<Datasets["changeCells"]>): Promise<ShowcaseCellsChanged> {
    return this.commands.execute(new ChangeWorkbookCellsCommand(params.id, params.sheetId, body.changes));
  }

  /**
   * Every matching row as the file asked for: CSV written as it is sent, or an Excel workbook or a PDF. A bad query is
   * refused before the first byte.
   */
  @DownloadHandler(showcaseDatasets.export)
  public async export({ params, body }: EndpointRequestInput<Datasets["export"]>): Promise<StreamableFile> {
    const file: DatasetExportFile = await this.queries.execute(new ExportDatasetQuery(params.id, body));
    return downloadOf(file);
  }

  /** Sets some fields of one row, if it is still at the version the editor saw. */
  @HttpHandler(showcaseDatasets.changeRow)
  public changeRow({ params, body }: EndpointRequestInput<Datasets["changeRow"]>): Promise<ShowcaseRowVersion> {
    return this.commands.execute(
      new ChangeDatasetRowCommand(params.id, params.rowId, new Map(Object.entries(body.changes)), body.version),
    );
  }

  /** Adds a row with the values given, last or right after a row (first, for `null`); the API makes its id. */
  @HttpHandler(showcaseDatasets.addRow)
  public addRow({ params, body }: EndpointRequestInput<Datasets["addRow"]>): Promise<ShowcaseRowVersion> {
    return this.commands.execute(new AddDatasetRowCommand(params.id, new Map(Object.entries(body.values)), body.afterRowId));
  }

  /** Removes one row, if it is still at the version the remover saw. */
  @HttpHandler(showcaseDatasets.removeRow)
  public removeRow({ params, query }: EndpointRequestInput<Datasets["removeRow"]>): Promise<ShowcaseRowRemoved> {
    return this.commands.execute(new RemoveDatasetRowCommand(params.id, params.rowId, query.version ?? null));
  }

  /** Sets the same fields on every row the filter and search match, if the rows confirmed are still as many. */
  @HttpHandler(showcaseDatasets.changeMatching)
  public changeMatching({ params, body }: EndpointRequestInput<Datasets["changeMatching"]>): Promise<ShowcaseRowsChanged> {
    return this.commands.execute(
      new ChangeMatchingRowsCommand(params.id, body.match, new Map(Object.entries(body.changes)), body.confirmed ?? null),
    );
  }

  /** Adds a copy of a row, every stored field copied, with the changes set on the copy, last or where it is asked. */
  @HttpHandler(showcaseDatasets.copyRow)
  public copyRow({ params, body }: EndpointRequestInput<Datasets["copyRow"]>): Promise<ShowcaseRowVersion> {
    return this.commands.execute(
      new CopyDatasetRowCommand(params.id, params.rowId, new Map(Object.entries(body.changes)), body.afterRowId),
    );
  }

  /** Puts a removed row back where it stood, a removal's Undo. */
  @HttpHandler(showcaseDatasets.restoreRow)
  public restoreRow({ params }: EndpointRequestInput<Datasets["restoreRow"]>): Promise<ShowcaseRowVersion> {
    return this.commands.execute(new RestoreDatasetRowCommand(params.id, params.rowId));
  }

  /** Moves a row in the manual order, before another row or last. */
  @HttpHandler(showcaseDatasets.moveRow)
  public moveRow({ params, body }: EndpointRequestInput<Datasets["moveRow"]>): Promise<ShowcaseRowVersion> {
    return this.commands.execute(new MoveDatasetRowCommand(params.id, params.rowId, body.beforeRowId, body.version));
  }

  /** Books every visit still to book on the target's sites; the API works their coverage and counts out again. */
  @HttpHandler(showcaseDatasets.bookVisits)
  public bookVisits({ params, body }: EndpointRequestInput<Datasets["bookVisits"]>): Promise<ShowcaseVisitsBooked> {
    return this.commands.execute(new BookVisitsCommand(params.id, body.target));
  }

  /** Puts booked visits back to book, a booking's Undo. */
  @HttpHandler(showcaseDatasets.releaseVisits)
  public releaseVisits({ params, body }: EndpointRequestInput<Datasets["releaseVisits"]>): Promise<ShowcaseVisitsReleased> {
    return this.commands.execute(new ReleaseVisitsCommand(params.id, body.visits));
  }

  /** One tick of a job queue: running jobs move on, and the first queued one starts when none ran. */
  @HttpHandler(showcaseDatasets.advanceJobs)
  public advanceJobs({ params }: EndpointRequestInput<Datasets["advanceJobs"]>): Promise<ShowcaseJobsAdvanced> {
    return this.commands.execute(new AdvanceJobsCommand(params.id));
  }

  /** Puts a failed job back in its queue from the start. */
  @HttpHandler(showcaseDatasets.retryJob)
  public retryJob({ params }: EndpointRequestInput<Datasets["retryJob"]>): Promise<ShowcaseRowVersion> {
    return this.commands.execute(new RetryJobCommand(params.id, params.rowId));
  }
}
