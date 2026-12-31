// The aggregators a grid knows: the built-ins plus a consumer's custom ones, by id. Keyed by a Map, so an id from a
// saved configuration can never reach an object's prototype.

import { BUILT_IN_AGGREGATORS, type GridAggregator } from "./aggregators";

/** The aggregators a grid can use, by id. */
export interface AggregatorRegistry {
  /** The aggregator with `id`, or `undefined` when there is none. */
  readonly get: (id: string) => GridAggregator | undefined;
  /** Every id, built-ins first, in registration order. */
  readonly ids: readonly string[];
}

/** Thrown when two aggregators share an id: a configuration error that would make results ambiguous. */
export class DuplicateAggregatorIdError extends Error {
  public readonly aggregatorId: string;

  /** Names the id that was registered twice. */
  public constructor(aggregatorId: string) {
    super(`Two aggregators share the id "${aggregatorId}". Give each custom aggregator an id of its own.`);
    this.name = "DuplicateAggregatorIdError";
    this.aggregatorId = aggregatorId;
  }
}

/**
 * The built-in aggregators plus `custom` ones. A custom aggregator cannot replace a built-in one: an id that is
 * already taken throws {@link DuplicateAggregatorIdError} (duplicate ids are the one configuration error that throws).
 */
export function createAggregatorRegistry(custom: readonly GridAggregator[] = []): AggregatorRegistry {
  const byId = new Map<string, GridAggregator>();
  for (const aggregator of [...BUILT_IN_AGGREGATORS, ...custom]) {
    if (byId.has(aggregator.id)) {
      throw new DuplicateAggregatorIdError(aggregator.id);
    }
    byId.set(aggregator.id, aggregator);
  }
  return { get: (id: string): GridAggregator | undefined => byId.get(id), ids: [...byId.keys()] };
}

/** The registry of the built-in aggregators only. */
export const DEFAULT_AGGREGATOR_REGISTRY: AggregatorRegistry = createAggregatorRegistry();
