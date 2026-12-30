import type { Todo } from "@repo/contracts";
import type { RequestError } from "@repo/query";
import { useOnline } from "@repo/query/offline";
import { Alert } from "@repo/ui-native/components/alert";
import { Button } from "@repo/ui-native/components/button";
import { EmptyState, ErrorState } from "@repo/ui-native/components/empty";
import { SkeletonGroup, SkeletonText } from "@repo/ui-native/components/skeleton";
import { MutedText } from "@repo/ui-native/components/text";
import { useRouter } from "expo-router";
import LockIcon from "lucide-react-native/icons/lock";
import Trash2Icon from "lucide-react-native/icons/trash-2";
import { type ReactElement, type ReactNode, useCallback } from "react";
import { View } from "react-native";

import { Screen } from "../../components/screen";
import { ScreenTitle } from "../../components/screen-title";
import { useRouteParams } from "../../lib/route-params";
import { DeleteTodo } from "./delete-todo";
import { EditTodoForm } from "./edit-todo-form";
import { LOCKED_REASON } from "./locked-reason";
import { useTodo } from "./model/todo-queries";
import { TODO_ROUTES, TodoRouteParamsSchema } from "./todo-routes";

/** The frame that the screen keeps in every state, so that the way back never moves. */
function TodoFrame({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <Screen testID="todo-screen">
      <ScreenTitle title="Edit todo" parent={TODO_ROUTES.list} />
      {children}
    </Screen>
  );
}

/** Shown for a link to a todo that was deleted or never was. */
function MissingTodo(): ReactElement {
  return <EmptyState title="This todo does not exist" message="It may have been deleted. Go back to see the others." />;
}

/** Shown in place of a todo that is not there yet. */
function AbsentTodo({
  error,
  isRetrying,
  onRetry,
}: {
  readonly error: RequestError | null;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}): ReactElement {
  const isOnline = useOnline();
  if (error?.code === "NOT_FOUND") return <MissingTodo />;
  if (!isOnline) return <EmptyState title="Not on this phone yet" message="Connect to the internet to load this todo." />;
  if (error !== null) {
    return <ErrorState message={error.message} retryLabel="Try again" onRetry={onRetry} retrying={isRetrying} />;
  }

  return (
    <SkeletonGroup accessibilityLabel="Loading the todo" className="gap-4">
      <SkeletonText size="2xl" widthClassName="w-3/4" />
      <SkeletonText size="base" widthClassName="w-1/3" />
    </SkeletonGroup>
  );
}

/** The form for one todo, when it was made and changed, and the way to delete it. A locked todo says why these do nothing. */
function TodoDetail({ todo }: { readonly todo: Todo }): ReactElement {
  const { locked = false } = todo;
  const router = useRouter();
  /** Goes to the list, which is behind this screen however it was opened. */
  const close = useCallback((): void => router.dismissTo(TODO_ROUTES.list), [router]);

  return (
    <>
      {locked ? <Alert tone="info" icon={LockIcon} title="This todo is locked" message={LOCKED_REASON} /> : null}
      <EditTodoForm todo={todo} onSaved={close} />
      <View className="gap-1">
        <MutedText>{`Added ${new Date(todo.createdAt).toLocaleString()}`}</MutedText>
        <MutedText>{`Last changed ${new Date(todo.updatedAt).toLocaleString()}`}</MutedText>
      </View>
      <DeleteTodo
        todo={todo}
        onDeleted={close}
        renderButton={(ask) => <Button label="Delete todo" icon={Trash2Icon} variant="outline" onPress={ask} disabled={locked} />}
      />
    </>
  );
}

/** One todo, to read and to change. What a list knows is shown right away, also offline. */
function TodoScreen({ id }: { readonly id: string }): ReactElement {
  const { data, error, isFetching, refetch } = useTodo(id);
  const isOnline = useOnline();
  const retry = useCallback((): void => void refetch(), [refetch]);
  if (data === undefined) {
    return (
      <TodoFrame>
        <AbsentTodo error={error} isRetrying={isFetching} onRetry={retry} />
      </TodoFrame>
    );
  }

  return (
    <TodoFrame>
      {error !== null && isOnline ? (
        <Alert tone="warning" title="This may be out of date" message={error.message}>
          <Button label="Try again" variant="outline" size="sm" loading={isFetching} onPress={retry} />
        </Alert>
      ) : null}
      <TodoDetail todo={data} />
    </TodoFrame>
  );
}

/** Reads which todo the address names. A link can carry anything, so an ID that is none leads to a todo that is not there. */
export function TodoRoute(): ReactElement {
  const params = useRouteParams(TodoRouteParamsSchema);
  if (params !== null) return <TodoScreen id={params.id} />;

  return (
    <TodoFrame>
      <MissingTodo />
    </TodoFrame>
  );
}
