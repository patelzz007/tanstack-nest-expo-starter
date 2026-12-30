import type { Todo } from "@repo/contracts";
import type { RequestError } from "@repo/query";
import { useOnline } from "@repo/query/offline";
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { EmptyState, ErrorState } from "@repo/ui-native/components/empty";
import { SkeletonGroup, SkeletonText } from "@repo/ui-native/components/skeleton";
import { Spinner } from "@repo/ui-native/components/spinner";
import type { UseInfiniteQueryResult } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { type ReactElement, useCallback } from "react";
import { FlatList, type ListRenderItemInfo, View } from "react-native";

import { ScreenFrame } from "../../components/screen";
import { ScreenTitle } from "../../components/screen-title";
import { useDebounced } from "../../lib/use-debounced";
import { LiveBadge } from "./live-badge";
import { useLiveTodos, useTodos } from "./model/todo-queries";
import { NewTodoForm } from "./new-todo-form";
import { TodoFilterBar } from "./todo-filter-bar";
import { TODO_ROUTES, type TodoListParams, TodoListParamsSchema } from "./todo-routes";
import { TodoRow } from "./todo-row";

const SEARCH_DELAY_MS = 300;
/** Asks for the next page when this many screens of rows are left. */
const LOAD_MORE_AHEAD = 0.5;
const PLACEHOLDER_ROWS: readonly string[] = ["w-2/3", "w-1/2", "w-3/4", "w-2/5", "w-3/5"];

type TodosResult = UseInfiniteQueryResult<Todo[], RequestError>;

/** Tells the rows apart. */
function keyOf({ id }: Todo): string {
  return id;
}

/** Shown in place of the rows when there are none: still loading, not on the phone, failed, or really none. */
function NoTodos({ todos, isFiltered }: { readonly todos: TodosResult; readonly isFiltered: boolean }): ReactElement {
  const isOnline = useOnline();
  const { data, error, isFetching, refetch } = todos;
  const retry = useCallback((): void => void refetch(), [refetch]);

  if (data !== undefined) {
    return isFiltered ? (
      <EmptyState title="No todo matches" message="Try another word, or show all todos." />
    ) : (
      <EmptyState title="No todos yet" message="Add the first one above." />
    );
  }
  if (!isOnline) return <EmptyState title="Not on this phone yet" message="Connect to the internet to load the todos." />;
  if (error !== null) {
    return <ErrorState message={error.message} retryLabel="Try again" onRetry={retry} retrying={isFetching} />;
  }

  return (
    <SkeletonGroup accessibilityLabel="Loading the todos" className="gap-7 pt-3">
      {PLACEHOLDER_ROWS.map((width): ReactElement => (
        <SkeletonText key={width} size="base" widthClassName={width} />
      ))}
    </SkeletonGroup>
  );
}

/** Says when the rows are not what was asked for: an old result, or the results of the search before this one. */
function StaleNotice({ todos }: { readonly todos: TodosResult }): ReactElement | null {
  const isOnline = useOnline();
  const { data, error, isFetching, isFetchNextPageError, isPlaceholderData, refetch } = todos;
  const retry = useCallback((): void => void refetch(), [refetch]);

  if (!isOnline && isPlaceholderData) {
    return <Alert tone="info" message="This search needs a connection. Until then you see the previous result." />;
  }
  // A page that failed has its own message at the end of the list, and the banner already says that the phone is offline.
  if (!isOnline || error === null || data === undefined || isFetchNextPageError) return null;

  return (
    <Alert tone="warning" title="This list may be out of date" message={error.message}>
      <Button label="Try again" variant="outline" size="sm" loading={isFetching} onPress={retry} />
    </Alert>
  );
}

/** The end of the list: the way to the next page. Scrolling asks for it too, but a screen reader needs a button. */
function MoreTodos({ todos }: { readonly todos: TodosResult }): ReactElement | null {
  const { error, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = todos;
  const loadMore = useCallback((): void => void fetchNextPage(), [fetchNextPage]);

  if (isFetchingNextPage) return <Spinner accessibilityLabel="Loading more todos" className="py-4" />;
  if (isFetchNextPageError && error !== null) {
    return <ErrorState message={error.message} retryLabel="Load more" onRetry={loadMore} className="py-4" />;
  }

  return hasNextPage ? <Button label="Load more" variant="outline" onPress={loadMore} className="my-4" /> : null;
}

/** All todos: add, search, filter, tick, open and delete. What others change appears by itself. */
export function TodosScreen(): ReactElement {
  const router = useRouter();
  const params = TodoListParamsSchema.parse(useLocalSearchParams());
  const text = useDebounced(params.text, SEARCH_DELAY_MS);
  const done = params.done === undefined ? undefined : params.done === "true";
  const todos = useTodos({ text, done });
  const { status } = useLiveTodos();
  const { fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = todos;

  const changeParams = useCallback((change: Partial<TodoListParams>): void => router.setParams(change), [router]);
  const open = useCallback((id: string): void => router.push(TODO_ROUTES.detail(id)), [router]);
  const renderRow = useCallback(({ item }: ListRenderItemInfo<Todo>) => <TodoRow todo={item} onOpen={open} />, [open]);
  /** Loads the next page. Not after a failure, which would repeat it for as long as the end is in view. */
  const onEndReached = useCallback((): void => {
    if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchNextPageError, isFetchingNextPage]);

  return (
    <ScreenFrame testID="todos-screen">
      <FlatList
        data={todos.data}
        renderItem={renderRow}
        keyExtractor={keyOf}
        onEndReached={onEndReached}
        onEndReachedThreshold={LOAD_MORE_AHEAD}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerClassName="grow px-5 py-6"
        testID="todo-list"
        ListHeaderComponent={
          <View className="gap-4 pb-4">
            <ScreenTitle title="Todos" parent="/">
              <LiveBadge status={status} />
            </ScreenTitle>
            <NewTodoForm />
            <TodoFilterBar params={params} onChange={changeParams} />
            <StaleNotice todos={todos} />
          </View>
        }
        ListEmptyComponent={<NoTodos todos={todos} isFiltered={text !== undefined || done !== undefined} />}
        ListFooterComponent={<MoreTodos todos={todos} />}
      />
    </ScreenFrame>
  );
}
