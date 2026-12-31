import { useLocalSearchParams, useRouter } from "expo-router";
import { type ReactElement, useCallback } from "react";

import { type TodoListParams, TodoListParamsSchema, TodosScreen } from "../../features/todos";

/** The list of todos. Its search and filter are in the address, which a link can carry anything in: it is read here. */
export default function TodosRoute(): ReactElement {
  const router = useRouter();
  const params = TodoListParamsSchema.parse(useLocalSearchParams());
  const changeParams = useCallback((change: Partial<TodoListParams>): void => router.setParams(change), [router]);

  return <TodosScreen params={params} onParamsChange={changeParams} />;
}
