import { type ApiClient, createApiClient } from "@repo/query";
import { toastMessage } from "@repo/ui/components/toast";

import { registerTodoUpdates } from "../features/todos/application/todo-cache";
import { apiUrl } from "./api-url";

/**
 * Builds the client of one browser tab or one server render. While rendering, the server calls the API directly; the
 * browser goes through this app's `/api`. The build replaces the condition, so the address stays out of the browser.
 */
export function startApiClient(): ApiClient {
  const client = createApiClient({
    baseUrl: import.meta.env.SSR ? apiUrl() : "/api",
    onChangeFailed: ({ error }): void => {
      toastMessage.error({ title: "Your change was not saved", description: error.message });
    },
  });
  registerTodoUpdates(client);

  return client;
}
