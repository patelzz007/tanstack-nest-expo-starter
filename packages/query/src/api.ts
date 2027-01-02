import {
  contract,
  type ContractTree,
  type DownloadEndpoint,
  gridContract,
  type StreamEndpoint,
  type UploadEndpoint,
} from "@repo/contracts";

import { type CommandCalls, type CommandEndpoint, commandCalls, type UploadCalls } from "./commands/command-calls.js";
import { type DownloadCalls, downloadCalls } from "./queries/download-calls.js";
import {
  type PageQueryCalls,
  pageQueryCalls,
  type PageQueryEndpoint,
  type QueryCalls,
  queryCalls,
  type QueryEndpoint,
} from "./queries/query-calls.js";
import { type StreamCalls, streamCalls } from "./queries/stream-calls.js";
import type { Runtime } from "./runtime.js";

/**
 * The calls an endpoint has, by its kind: a query (GET or QUERY) only reads, a command (POST, PUT, PATCH, DELETE or an
 * upload) asks the server for a change, a stream is a query that stays open, and a download answers with a file.
 */
type CallsOf<TEndpoint> = TEndpoint extends StreamEndpoint
  ? StreamCalls<TEndpoint>
  : TEndpoint extends DownloadEndpoint
    ? DownloadCalls<TEndpoint>
    : TEndpoint extends UploadEndpoint
      ? UploadCalls<TEndpoint>
      : TEndpoint extends PageQueryEndpoint
        ? PageQueryCalls<TEndpoint>
        : TEndpoint extends QueryEndpoint
          ? QueryCalls<TEndpoint>
          : TEndpoint extends CommandEndpoint
            ? CommandCalls<TEndpoint>
            : undefined;

/** Every endpoint of a contract under its own name, so that one that is forgotten or misnamed fails to compile. */
export type ApiOf<TContract extends ContractTree> = {
  readonly [TResource in keyof TContract]: {
    readonly [TAction in keyof TContract[TResource]]: CallsOf<TContract[TResource][TAction]>;
  } & {
    /** The start of every key of the resource, to refresh all its data: `invalidateQueries({ queryKey: api.todos.pathKey() })`. */
    readonly pathKey: () => readonly [TResource];
  };
};

/**
 * The endpoints that every app may call: the public contract and the grids' (`gridContract`). The grids' endpoints are
 * never batched, since the API runs only the public contract from a batch.
 */
export type Api = ApiOf<typeof contract> & ApiOf<typeof gridContract>;

/**
 * Builds the calls of every endpoint: `api.todos.byId.queryOptions(...)`. Written out one line per endpoint, because a
 * loop over the contract would lose the types. To add an endpoint, add its line; the compiler asks for it.
 */
export function createApi(runtime: Runtime): Api {
  const { health, todos } = contract;
  const { todoGrid, showcaseDatasets, generatedRecords } = gridContract;

  return {
    health: {
      pathKey: (): readonly ["health"] => ["health"],
      check: queryCalls(runtime, ["health", "check"], health.check),
    },
    todos: {
      pathKey: (): readonly ["todos"] => ["todos"],
      list: pageQueryCalls(runtime, ["todos", "list"], todos.list),
      byId: queryCalls(runtime, ["todos", "byId"], todos.byId),
      search: pageQueryCalls(runtime, ["todos", "search"], todos.search),
      create: commandCalls(runtime, ["todos", "create"], todos.create),
      replace: commandCalls(runtime, ["todos", "replace"], todos.replace),
      update: commandCalls(runtime, ["todos", "update"], todos.update),
      remove: commandCalls(runtime, ["todos", "remove"], todos.remove),
      changes: streamCalls(runtime, ["todos", "changes"], todos.changes),
    },
    todoGrid: {
      pathKey: (): readonly ["todoGrid"] => ["todoGrid"],
      page: queryCalls(runtime, ["todoGrid", "page"], todoGrid.page),
      facets: queryCalls(runtime, ["todoGrid", "facets"], todoGrid.facets),
      analytics: queryCalls(runtime, ["todoGrid", "analytics"], todoGrid.analytics),
      export: downloadCalls(runtime, ["todoGrid", "export"], todoGrid.export),
      update: commandCalls(runtime, ["todoGrid", "update"], todoGrid.update),
      remove: commandCalls(runtime, ["todoGrid", "remove"], todoGrid.remove),
    },
    showcaseDatasets: {
      pathKey: (): readonly ["showcaseDatasets"] => ["showcaseDatasets"],
      meta: queryCalls(runtime, ["showcaseDatasets", "meta"], showcaseDatasets.meta),
      page: queryCalls(runtime, ["showcaseDatasets", "page"], showcaseDatasets.page),
      facets: queryCalls(runtime, ["showcaseDatasets", "facets"], showcaseDatasets.facets),
      analytics: queryCalls(runtime, ["showcaseDatasets", "analytics"], showcaseDatasets.analytics),
      importPreview: queryCalls(runtime, ["showcaseDatasets", "importPreview"], showcaseDatasets.importPreview),
      workbookSheet: queryCalls(runtime, ["showcaseDatasets", "workbookSheet"], showcaseDatasets.workbookSheet),
      export: downloadCalls(runtime, ["showcaseDatasets", "export"], showcaseDatasets.export),
      changeRow: commandCalls(runtime, ["showcaseDatasets", "changeRow"], showcaseDatasets.changeRow),
      addRow: commandCalls(runtime, ["showcaseDatasets", "addRow"], showcaseDatasets.addRow),
      removeRow: commandCalls(runtime, ["showcaseDatasets", "removeRow"], showcaseDatasets.removeRow),
      copyRow: commandCalls(runtime, ["showcaseDatasets", "copyRow"], showcaseDatasets.copyRow),
      moveRow: commandCalls(runtime, ["showcaseDatasets", "moveRow"], showcaseDatasets.moveRow),
      restoreRow: commandCalls(runtime, ["showcaseDatasets", "restoreRow"], showcaseDatasets.restoreRow),
      changeMatching: commandCalls(runtime, ["showcaseDatasets", "changeMatching"], showcaseDatasets.changeMatching),
      bookVisits: commandCalls(runtime, ["showcaseDatasets", "bookVisits"], showcaseDatasets.bookVisits),
      releaseVisits: commandCalls(runtime, ["showcaseDatasets", "releaseVisits"], showcaseDatasets.releaseVisits),
      advanceJobs: commandCalls(runtime, ["showcaseDatasets", "advanceJobs"], showcaseDatasets.advanceJobs),
      retryJob: commandCalls(runtime, ["showcaseDatasets", "retryJob"], showcaseDatasets.retryJob),
      changeCells: commandCalls(runtime, ["showcaseDatasets", "changeCells"], showcaseDatasets.changeCells),
    },
    generatedRecords: {
      pathKey: (): readonly ["generatedRecords"] => ["generatedRecords"],
      page: queryCalls(runtime, ["generatedRecords", "page"], generatedRecords.page),
    },
  };
}
