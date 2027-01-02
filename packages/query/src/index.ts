// The part of the package that runs everywhere. It is all an app sees of TanStack Query, which it never imports itself.
export type { Api } from "./api.js";
export { createApiClient } from "./api-client.js";
export { api } from "./api-hooks.js";
export { ApiProvider } from "./api-provider.js";
export type { CacheEditor } from "./cache/cache-editor.js";
export type { ApiClient, ApiClientConfig } from "./client-parts.js";
export { useApiClient } from "./client-context.js";
export { collectFailures } from "./commands/collect-failures.js";
export type { ChangeResult } from "./commands/command-hooks.js";
export type { DownloadCalls, DownloadedFile } from "./queries/download-calls.js";
export type { LoadedResult, NextPage, PagesResult, ReadResult } from "./queries/query-hooks.js";
export {
  createGridCommandAdapter,
  type GridBulkCalls,
  gridBulkChange,
  gridChange,
  type GridChange,
  type GridChangeFailure,
  type GridChangeTarget,
  type GridCommandAdapterOptions,
  type GridCommandRoute,
} from "./grid/grid-command-adapter.js";
export {
  createGridAnalyticsAdapter,
  type GridAnalyticsAdapterOptions,
  type GridAnalyticsCalls,
} from "./grid/grid-analytics-adapter.js";
export { createGridFacetAdapter, type GridFacetAdapterOptions, type GridFacetCalls } from "./grid/grid-facet-adapter.js";
export {
  createGridQueryAdapter,
  gridEndpointSource,
  type GridPageCalls,
  SERVER_GRID_CAPABILITIES,
  type GridQuerySource,
  type GridReadOptions,
  type GridReadQuery,
} from "./grid/grid-query-adapter.js";
export {
  showcaseDatasetAnalytics,
  showcaseDatasetFacets,
  showcaseDatasetSource,
  type ShowcaseDatasetSourceOptions,
  type ShowcaseImportPreviewInput,
  showcaseImportPreviewRequest,
  showcaseImportPreviewSource,
  showcaseJobRetry,
  type ShowcaseJobRetryInput,
  showcaseJobsAdvance,
  type ShowcaseJobsAdvanceInput,
  type ShowcaseRowParser,
  showcaseRowChange,
  type ShowcaseRowAddInput,
  type ShowcaseRowChangeInput,
  type ShowcaseRowRemoveInput,
  type ShowcaseRowsChangeMatchingInput,
  showcaseRowAdd,
  showcaseRowRemove,
  showcaseRowsChangeMatching,
  showcaseRowCopy,
  type ShowcaseRowCopyInput,
  showcaseRowMove,
  type ShowcaseRowMoveInput,
  showcaseRowRestore,
  type ShowcaseRowRestoreInput,
  showcaseVisitsBook,
  type ShowcaseVisitsBookInput,
  showcaseVisitsRelease,
  type ShowcaseVisitsReleaseInput,
  FIXED_ORDER_GRID_CAPABILITIES,
  showcaseCellsChange,
  type ShowcaseCellsChangeInput,
  showcaseWorkbookSheetSource,
} from "./grid/showcase-dataset-sources.js";
// The grid's port types the adapters above fill, named here so an app's application layer, which knows only this
// package and the contracts, can spell them without importing the kit's logic.
export type {
  GridAnalyticsPort,
  GridBulkActionCommand,
  GridCallOptions,
  GridCellValue,
  GridCellEditCommand,
  GridCommandBase,
  GridCommandPort,
  GridFacetPort,
  GridQueryPort,
  GridQuerySnapshot,
  GridQueryWatch,
  GridRecordTarget,
  GridTransactionCommand,
  ServerExportRequest,
  ServerExportResponse,
} from "@repo/ui-kit-logic";
export type { ChangeFailure, CreateId, FetchFunction, HeadersFunction, UploadFile } from "./ports.js";
export { type InfiniteResultOptions, joinPages, type Pages, type QueryResultOptions } from "./queries/query-calls.js";
export { type FailureReason, RequestError } from "./request-error.js";
export { useApiInfiniteQuery, useApiQuery, useApiSuspenseQuery } from "./queries/use-api-query.js";
export { useCached } from "./queries/use-cached.js";
export { type Refreshable, useRefresh } from "./queries/use-refresh.js";
export type { SubscriptionState, SubscriptionStatus } from "./queries/use-subscription.js";
export { type Task, type TaskOptions, useTask } from "./use-task.js";
