import { type ApiClient, createApiClient, RequestError } from "@repo/query";
import { toastMessage } from "@repo/ui/components/toast";

import { registerTodoUpdates } from "../features/todos/model/todo-cache";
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

  const { queries } = client.queryClient.getDefaultOptions();
  client.queryClient.setDefaultOptions({
    // Loaders do the fetching. A failure is shown with a way to try again, not as if it were still loading.
    queries: { ...queries, retryOnMount: false },
    // Our own errors are made to be shown. Any other could reveal something about the server.
    dehydrate: { shouldRedactErrors: (error): boolean => !(error instanceof RequestError) },
  });
  registerTodoUpdates(client);

  return client;
}
