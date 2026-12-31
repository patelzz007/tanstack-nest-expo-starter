import { type ApiClient, createApiClient } from "@repo/query";

import type { FakeTodoApi } from "../../../../packages/query/test/fake-todo-api";
import { registerTodoUpdates } from "../../src/features/todos/application/todo-cache";

/** A client on a fake API, prepared as the app prepares it, with the messages of failed changes. */
export function createTodoClient(server: FakeTodoApi): { client: ApiClient; messages: string[] } {
  const messages: string[] = [];
  const client = createApiClient({
    baseUrl: "https://api.test",
    fetch: server.fetch,
    onChangeFailed: ({ error }): void => void messages.push(error.message),
  });
  registerTodoUpdates(client);

  return { client, messages };
}
