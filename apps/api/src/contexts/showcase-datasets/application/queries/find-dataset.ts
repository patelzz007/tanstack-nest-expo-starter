import type { ShowcaseDatasetRepository, StoredShowcaseDataset } from "../ports/showcase-datasets.js";
import { DatasetNotFoundError } from "../showcase-dataset-errors.js";

/** The dataset with this id. Fails with `DatasetNotFoundError` when there is none. */
export async function findDataset(repository: ShowcaseDatasetRepository, id: string): Promise<StoredShowcaseDataset> {
  const stored = await repository.find(id);
  if (stored === null) throw new DatasetNotFoundError();
  return stored;
}
