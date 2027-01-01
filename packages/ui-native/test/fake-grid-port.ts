// A typed fake of the grid's read, facet and command ports for the native tables' tests: each records what it was
// asked, and answers with what the test's `respond` says (at once, or when the test lets it, with `deferred`). The
// fake computes nothing itself: a test that needs rows sorted or filtered says how in its own `respond`, so the only
// meaning of a query is the server's (the API's own tests hold it).

import type { GridFacetRequest, GridFacets, GridPage, GridQuery } from "@repo/contracts";
import {
  gridApplied,
  gridErr,
  gridOk,
  type GridCallOptions,
  type GridCommandPort,
  type GridCommandResult,
  type GridFacetPort,
  type GridLoadError,
  type GridQueryPort,
  type GridResult,
  type GridTransactionCommand,
} from "@repo/ui-kit-logic";

/** A read's answer: a page or a failure. */
export type FakeResult<TRow> = GridResult<GridPage<TRow>, GridLoadError>;

/** What a fake read answers: a page, a failure, or a promise of either (to hold a load open). */
export type FakeAnswer<TRow> = FakeResult<TRow> | Promise<FakeResult<TRow>>;

/** A read port that records each query. */
export interface FakeGridPort<TRow> extends GridQueryPort<TRow> {
  readonly queries: GridQuery[];
  /** The last query asked for, or `undefined` before any. */
  readonly lastQuery: () => GridQuery | undefined;
}

/** A read port over `respond`, with no cache (no `peek`, no `watch`). */
export function createFakeGridPort<TRow>(respond: (query: GridQuery) => FakeAnswer<TRow>): FakeGridPort<TRow> {
  const queries: GridQuery[] = [];
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    queries,
    lastQuery: (): GridQuery | undefined => queries.at(-1),
    load: async (query: GridQuery, _options: GridCallOptions): Promise<GridResult<GridPage<TRow>, GridLoadError>> => {
      queries.push(query);
      return respond(query);
    },
  };
}

/** A page of `rows` out of `total`, the last one. */
export function fakePage<TRow>(
  rows: readonly TRow[],
  total: number | null = rows.length,
  nextCursor: string | null = null,
): FakeResult<TRow> {
  return gridOk<GridPage<TRow>>({ rows, total, nextCursor });
}

/** A failed read. */
export function fakeFailure<TRow>(message: string): FakeResult<TRow> {
  return gridErr<GridLoadError>({ code: "unavailable", message });
}

/** A promise the test settles: `resolve` it to finish a load it held open. */
export interface Deferred<TValue> {
  readonly promise: Promise<TValue>;
  readonly resolve: (value: TValue) => void;
  readonly reject: (reason: Error) => void;
}

/** A promise to settle later. */
export function deferred<TValue>(): Deferred<TValue> {
  let resolve: (value: TValue) => void = (): void => undefined;
  let reject: (reason: Error) => void = (): void => undefined;
  const promise = new Promise<TValue>((settle, fail): void => {
    resolve = settle;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/** A facet port that records each request and answers with `respond`. */
export interface FakeFacetPort extends GridFacetPort {
  readonly requests: GridFacetRequest[];
}

/** A facet port over `respond`. */
export function createFakeFacetPort(respond: (request: GridFacetRequest) => GridFacets | Promise<GridFacets>): FakeFacetPort {
  const requests: GridFacetRequest[] = [];
  return {
    requests,
    facets: async (request: GridFacetRequest): Promise<GridResult<GridFacets, GridLoadError>> => {
      requests.push(request);
      return gridOk(await respond(request));
    },
  };
}

/** A command port that records each command and answers with `respond` (applied by default). */
export interface FakeCommandPort extends GridCommandPort<GridTransactionCommand> {
  readonly commands: GridTransactionCommand[];
}

/** A command port over `respond`. */
export function createFakeCommandPort(
  respond: (command: GridTransactionCommand) => GridCommandResult | Promise<GridCommandResult> = (
    command: GridTransactionCommand,
  ): GridCommandResult => gridApplied(command.commandId),
): FakeCommandPort {
  const commands: GridTransactionCommand[] = [];
  return {
    commands,
    execute: async (command: GridTransactionCommand): Promise<GridCommandResult> => {
      commands.push(command);
      return respond(command);
    },
  };
}
