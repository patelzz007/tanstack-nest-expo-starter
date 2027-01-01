// Aggregating on the server: the read side of "group, measure and total these records where they live". A grid
// sends a GridAggregateRequest (grouping levels, optional pivot columns, measures with their aggregations, which
// totals) beside its query, through the GridAggregateSource port; the server answers with a GridAggregateResponse.
// The wire schemas are in `@repo/contracts` (owner answer 3). `readGridAggregateResponse` is the anti-corruption
// layer: it checks a response against them and turns it into the grid's own aggregate values. Only a server
// computes the aggregates; the pivot tests answer through an in-memory double
// (`pivot/__tests__/local-aggregate-source.ts`) that answers as a server does.

import {
  GridAggregateResponseSchema,
  IntegerWireSchema,
  type AggregateEntryWire,
  type AggregateValueWire,
  type GridAggregateRequest,
  type GridAggregateResponse,
} from "@repo/contracts";

import type { DataValue } from "../../rich-text/data-value";
import { GridDecimal } from "../decimal/decimal";
import { groupPathId, type GroupKey } from "../grouping/group-key";
import { resolveCurrencyUnit, type CurrencyMinorUnitLookup } from "../money/currency";
import { Money } from "../money/money";
import type { AggregateEntry, AggregateValue } from "./aggregate-value";

/**
 * The port through which the grid aggregates on the server. `TQuery` is the grid's query (filters, search): the
 * server aggregates exactly the records that query matches, and enforces who may see them. A source rejects with
 * the signal's reason when the signal aborts.
 */
export interface GridAggregateSource<TQuery> {
  readonly aggregate: (
    query: TQuery,
    request: GridAggregateRequest,
    options: { readonly signal: AbortSignal },
  ) => Promise<GridAggregateResponse>;
}

/** One aggregate as the grid reads it from a server: no sample stats, which only the server saw. */
export type ServerAggregateEntry = Omit<AggregateEntry, "stats">;

/** One group as the grid reads it. Its `id` is the group id of its row path followed by its column path. */
export interface ServerAggregateGroup {
  readonly id: string;
  readonly path: readonly GroupKey[];
  readonly columnPath: readonly GroupKey[];
  readonly rowCount: number;
  readonly aggregates: readonly ServerAggregateEntry[];
}

/** A server response as the grid's read model. */
export interface ServerAggregateResult {
  readonly groups: readonly ServerAggregateGroup[];
  readonly total: { readonly rowCount: number; readonly aggregates: readonly ServerAggregateEntry[] } | null;
  readonly truncated: { readonly hiddenGroups: number; readonly hiddenRows: number } | null;
}

/** The outcome of reading a server response: the read model, or the issues that made it unreadable. */
export type ServerAggregateReadResult =
  | { readonly ok: true; readonly value: ServerAggregateResult }
  | { readonly ok: false; readonly issues: readonly string[] };

/** An `invalid-response` error value. */
function invalidResponse(message: string): AggregateValue {
  return { kind: "error", code: "invalid-response", message };
}

/** A wire aggregate as the grid's value. Money needs its currency's exponent; an unknown currency is an error value. */
export function fromWireAggregateValue(wire: AggregateValueWire, lookup: CurrencyMinorUnitLookup): AggregateValue {
  switch (wire.kind) {
    case "decimal": {
      const parsed = GridDecimal.parse(wire.value);
      return parsed.ok
        ? { kind: "decimal", value: parsed.value }
        : invalidResponse(`"${parsed.error.preview}" is not a decimal.`);
    }
    case "money": {
      const unit = resolveCurrencyUnit(wire.currency, lookup);
      if (!unit.ok) {
        return invalidResponse(`The currency "${wire.currency}" is not known (${unit.error.kind}).`);
      }
      return IntegerWireSchema.safeParse(wire.minor).success
        ? { kind: "money", value: Money.ofMinor(BigInt(wire.minor), unit.value) }
        : invalidResponse(`"${wire.minor}" is not a whole number of minor units.`);
    }
    case "count":
    case "empty":
    case "division-by-zero":
    case "error":
      return wire;
  }
}

/** A grid aggregate as it travels on the wire. */
export function toWireAggregateValue(value: AggregateValue): AggregateValueWire {
  switch (value.kind) {
    case "decimal":
      return { kind: "decimal", value: value.value.toString() };
    case "money":
      return { kind: "money", currency: value.value.unit.code, minor: value.value.minor.toString() };
    case "count":
    case "empty":
    case "division-by-zero":
    case "error":
      return value;
  }
}

/** Checks a server response and turns it into the grid's read model. */
export function readGridAggregateResponse(input: DataValue, lookup: CurrencyMinorUnitLookup): ServerAggregateReadResult {
  const parsed = GridAggregateResponseSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) };
  }
  const entries = (aggregates: readonly AggregateEntryWire[]): ServerAggregateEntry[] =>
    aggregates.map((entry) => ({
      measure: entry.measure,
      aggregator: entry.aggregator,
      value: fromWireAggregateValue(entry.value, lookup),
    }));
  const { groups, total, truncated } = parsed.data;
  return {
    ok: true,
    value: {
      groups: groups.map((group) => ({
        id: groupPathId([...group.path, ...group.columnPath]),
        path: group.path,
        columnPath: group.columnPath,
        rowCount: group.rowCount,
        aggregates: entries(group.aggregates),
      })),
      total: total === null ? null : { rowCount: total.rowCount, aggregates: entries(total.aggregates) },
      truncated,
    },
  };
}
