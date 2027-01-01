import { Inject } from "@nestjs/common";
import { Command, CommandHandler, type ICommandHandler } from "@nestjs/cqrs";
import type { ShowcaseVisit, ShowcaseVisitsReleased } from "@repo/contracts";

import { isVisitPlan, releaseVisits } from "../../domain/service-visit-plan.js";
import type { DatasetRow } from "../../domain/showcase-dataset.js";
import { ShowcaseDatasetRepository } from "../ports/showcase-datasets.js";
import { findDataset } from "../queries/find-dataset.js";
import { DatasetNotAVisitPlanError } from "../showcase-dataset-errors.js";

/** Puts booked visits back to book: the Undo of a booking. */
export class ReleaseVisitsCommand extends Command<ShowcaseVisitsReleased> {
  public constructor(
    public readonly datasetId: string,
    public readonly visits: readonly ShowcaseVisit[],
  ) {
    super();
  }
}

/**
 * Puts each named visit that is still booked back to book, by the visit plan's rule, which works each site's coverage
 * and counts out again; a named visit that is no longer booked is left. Answers how many visits it put back.
 */
@CommandHandler(ReleaseVisitsCommand)
export class ReleaseVisitsHandler implements ICommandHandler<ReleaseVisitsCommand> {
  public constructor(@Inject(ShowcaseDatasetRepository) private readonly datasets: ShowcaseDatasetRepository) {}

  /** How many visits are to book again. Fails when the dataset is missing or holds no visit plan. */
  public async execute({ datasetId, visits }: ReleaseVisitsCommand): Promise<ShowcaseVisitsReleased> {
    const { dataset } = await findDataset(this.datasets, datasetId);
    if (!isVisitPlan(dataset.fields)) throw new DatasetNotAVisitPlanError();
    const daysBySite = new Map<string, string[]>();
    for (const { rowId, day } of visits) daysBySite.set(rowId, [...(daysBySite.get(rowId) ?? []), day]);
    let released = 0;
    for (const [rowId, days] of daysBySite) {
      dataset.revise(rowId, (row: DatasetRow): DatasetRow | null => {
        const release = releaseVisits(row, days);
        released += release.days.length;
        return release.days.length === 0 ? null : release.row;
      });
    }
    return { released };
  }
}
