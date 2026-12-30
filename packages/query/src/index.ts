// The part of the package that runs everywhere. It is all an app sees of TanStack Query, which it never imports itself.
export type { Api } from "./api.js";
export { type ApiClient, type ApiClientConfig, type ChangeFailure, createApiClient } from "./api-client.js";
export { api } from "./api-hooks.js";
export { ApiProvider } from "./api-provider.js";
export type { CacheEditor } from "./cache-editor.js";
export { useApiClient } from "./client-context.js";
export type { UploadFile } from "./connection.js";
export { collectFailures } from "./failures.js";
export type { ChangeResult, LoadedResult, NextPage, PagesResult, ReadResult } from "./hooks.js";
export type { FetchFunction, HeadersFunction } from "./http.js";
export { type InfiniteResultOptions, joinPages, type Pages, type QueryResultOptions } from "./reads.js";
export { type FailureReason, RequestError } from "./request-error.js";
export { useApiInfiniteQuery, useApiQuery } from "./use-api-query.js";
export { useCached } from "./use-cached.js";
export { type Refreshable, useRefresh } from "./use-refresh.js";
export type { SubscriptionState, SubscriptionStatus } from "./use-subscription.js";
export { type Task, type TaskOptions, useTask } from "./use-task.js";
