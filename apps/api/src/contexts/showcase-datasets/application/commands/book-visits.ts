import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseVisit, ShowcaseVisitsBooked, ShowcaseVisitTarget } from "@repo/contracts";

import { bookVisits, isVisitPlan } from "../../domain/service-visit-plan.js";
import type { DatasetRow, ShowcaseDataset } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetGrid, ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetMatchCountConflictError, DatasetNotAVisitPlanError } from "../showcase-dataset-errors.js";

/** Books every visit still to book on a target's sites (the "Book all" of a visit plan). */
export class BookVisitsCommand extends Command<ShowcaseVisitsBooked> {
  public constructor(
    public readonly datasetId: string,
    public readonly target: ShowcaseVisitTarget,
  ) {
    super();
  }
}

/**
 * Books the visits by the visit plan's rule, which works each site's coverage and counts out again, held in memory
 * until the API stops. "All matching" finds the sites with the grid's own filter and search, and must still match the
 * number the person confirmed. Answers the visits it booked, for an Undo, never the rows (CQRS).
 */
@CommandHandler(BookVisitsCommand)
export class BookVisitsHandler implements ICommandHandler<BookVisitsCommand> {
  public constructor(
    @Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository,
    @Inject(ShowcaseDatasetGrid) private readonly grid: Pick<ShowcaseDatasetGrid, "matchingIds">,
  ) {}

  /**
   * The visits booked. Fails when the dataset is missing or holds no visit plan, or when "all matching" matches another
   * number of sites than the one confirmed.
   */
  public async execute({ datasetId, target }: BookVisitsCommand): Promise<ShowcaseVisitsBooked> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    if (!isVisitPlan(dataset.fields)) throw new DatasetNotAVisitPlanError();
    const visits: ShowcaseVisit[] = [];
    for (const rowId of new Set(this.sitesOf(dataset, target))) {
      dataset.revise(rowId, (row: DatasetRow): DatasetRow | null => {
        const booking = bookVisits(row);
        for (const day of booking.days) visits.push({ rowId, day });
        return booking.days.length === 0 ? null : booking.row;
      });
    }
    return { visits };
  }

  /** The ids of the target's sites. Fails when "all matching" no longer matches the confirmed count. */
  private sitesOf(dataset: ShowcaseDataset, target: ShowcaseVisitTarget): readonly string[] {
    if (target.kind === "rows") return target.rowIds;
    const excluded = new Set(target.excludedRowIds);
    const sites = this.grid.matchingIds(dataset, target.match).filter((rowId: string): boolean => !excluded.has(rowId));
    if (sites.length !== target.count) throw new DatasetMatchCountConflictError(target.count, sites.length);
    return sites;
  }
}
