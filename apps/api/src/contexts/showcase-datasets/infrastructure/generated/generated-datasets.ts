// The showcase datasets too large to keep as JSON (50,000 to 100,000 rows): the API makes their rows from seeds
// instead. Each row is made from its own stream, `mixSeed(seedOf(datasetId), index)`, exactly as the admin showcase
// made it, so the rows here are the rows it showed, byte for byte.

import { AUDIT_LOG_ID, AUDIT_LOG_SIZE, auditEventAt } from "./audit-log.js";
import {
  INVENTORY_MANAGER_DEFAULT_SIZE,
  INVENTORY_MANAGER_ID,
  INVENTORY_MANAGER_MAX_SIZE,
  inventoryRowAt,
} from "./inventory-manager.js";
import {
  PROSPECT_DATABASE_DEFAULT_SIZE,
  PROSPECT_DATABASE_ID,
  PROSPECT_DATABASE_MAX_SIZE,
  prospectRowAt,
} from "./prospect-database.js";
import { rowStream, type SampleRandom } from "./sample-random.js";

/** A value of a row as plain JSON. */
export type GeneratedJson = string | number | boolean | null | GeneratedJson[] | { [key: string]: GeneratedJson };

/** A row as plain JSON. */
export type GeneratedRow = Record<string, GeneratedJson>;

/** How one generated dataset makes its rows. */
interface GeneratedDefinition {
  readonly id: string;
  /** The rows made for a size that is not a finite number. */
  readonly defaultSize: number;
  /** The most rows there are; a larger size is clamped to it. */
  readonly maxSize: number;
  readonly rowAt: (random: SampleRandom, index: number) => GeneratedRow;
}

const DEFINITIONS: readonly GeneratedDefinition[] = [
  {
    id: INVENTORY_MANAGER_ID,
    defaultSize: INVENTORY_MANAGER_DEFAULT_SIZE,
    maxSize: INVENTORY_MANAGER_MAX_SIZE,
    rowAt: inventoryRowAt,
  },
  {
    id: PROSPECT_DATABASE_ID,
    defaultSize: PROSPECT_DATABASE_DEFAULT_SIZE,
    maxSize: PROSPECT_DATABASE_MAX_SIZE,
    rowAt: prospectRowAt,
  },
  { id: AUDIT_LOG_ID, defaultSize: AUDIT_LOG_SIZE, maxSize: AUDIT_LOG_SIZE, rowAt: auditEventAt },
];

/** A size clamped to `0…max`, as the admin clamped it; the default for anything that is not a finite number. */
export function clampGeneratedSize(size: number, fallback: number, max: number): number {
  if (!Number.isFinite(size)) {
    return fallback;
  }
  return Math.min(Math.max(0, Math.floor(size)), max);
}

/** The generator of one dataset: its first `size` rows, each from its own seed. */
function generatorOf(definition: GeneratedDefinition): (size: number) => GeneratedRow[] {
  return (size: number): GeneratedRow[] =>
    Array.from({ length: clampGeneratedSize(size, definition.defaultSize, definition.maxSize) }, (_, index): GeneratedRow =>
      definition.rowAt(rowStream(definition.id, index), index),
    );
}

/** The generators by dataset id: the first `size` rows of the dataset, made from their seeds. */
export const GENERATED_DATASETS: ReadonlyMap<string, (size: number) => GeneratedRow[]> = new Map(
  DEFINITIONS.map((definition): [string, (size: number) => GeneratedRow[]] => [definition.id, generatorOf(definition)]),
);
