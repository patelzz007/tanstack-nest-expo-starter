import { type AdminClient, createAdminClient } from "@repo/query/admin";

import type { FakeTodoApi } from "../../../../packages/query/test/fake-todo-api";
import { registerAdminUpdates, registerTodoUpdates } from "../../src/features/todos/application/todo-cache";

/** A client on a fake API, prepared as the app prepares it, with the messages of failed changes. */
export function createTodoClient(server: FakeTodoApi): { client: AdminClient; messages: string[] } {
  const messages: string[] = [];
  const client = createAdminClient({
    baseUrl: "https://api.test",
    fetch: server.fetch,
    onChangeFailed: ({ error }): void => void messages.push(error.message),
  });
  registerTodoUpdates(client);
  registerAdminUpdates(client);

  return { client, messages };
}
