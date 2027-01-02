import type { DatasetRow, ShowcaseDataset } from "../../domain/showcase-dataset.js";
import { isSloSet, type SloWhatIf, sloUnder } from "../../domain/slo-measure.js";
import { DatasetNotAnSloSetError } from "../showcase-dataset-errors.js";

/** No what-if: every SLO keeps its own objective and window. */
export const NO_WHAT_IF: SloWhatIf = { objective: null, window: null };

/**
 * The dataset a read runs over (#51, D4): as stored with no what-if, or a set of SLOs each measured again under the
 * what-if, for the grid to filter, sort, count and aggregate. Nothing is stored. Fails with `DatasetNotAnSloSetError`
 * when a what-if is given for a dataset that holds no SLOs.
 */
export function datasetUnder(dataset: ShowcaseDataset, whatIf: SloWhatIf): ShowcaseDataset {
  if (whatIf.objective === null && whatIf.window === null) return dataset;
  if (!isSloSet(dataset.fields)) throw new DatasetNotAnSloSetError();
  return dataset.seenAs((row: DatasetRow): DatasetRow => sloUnder(row, whatIf));
}
