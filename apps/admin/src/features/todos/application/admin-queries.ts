// The admin queries of the todos feature: the overview, the activity and the trash. Screens call these and never
// `@repo/query`.
import type { Activity, TodoOverview, TrashedTodo } from "@repo/contracts/admin";
import { joinPages, type PagesResult, type ReadResult } from "@repo/query";
import { adminApi } from "@repo/query/admin";

/** The numbers about all todos, as a screen gets them. */
export type OverviewResult = ReadResult<TodoOverview>;
/** What happened to the todos, as a screen gets it, with the way to older entries. */
export type ActivityResult = PagesResult<Activity[]>;
/** The deleted todos, as a screen gets them, with the way to older ones. */
export type TrashResult = PagesResult<TrashedTodo[]>;
/** The part of a list that a button for more needs. */
export type { NextPage } from "@repo/query";

/** What `useActivity` asks for. A route loader has to ask for the same: 20 entries at a time. */
export const ACTIVITY_INPUT = { query: { limit: 20 } };

/** The numbers about all todos. */
export function useOverview(): OverviewResult {
  return adminApi.overview.useQuery();
}

/** What happened to the todos, the newest first, as far back as was asked for. */
export function useActivity(): ActivityResult {
  return adminApi.activity.useInfiniteQuery(ACTIVITY_INPUT, { select: joinPages });
}

/** The deleted todos, the latest first, as far back as was asked for. */
export function useTrash(): TrashResult {
  return adminApi.trash.useInfiniteQuery({}, { select: joinPages });
}
