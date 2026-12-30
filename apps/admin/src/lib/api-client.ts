import { adminHeaders } from "@repo/contracts/admin";
import { RequestError } from "@repo/query";
import { type AdminClient, createAdminClient } from "@repo/query/admin";
import { toastMessage } from "@repo/ui/components/toast";

import { registerAdminUpdates, registerTodoUpdates } from "../features/todos/model/todo-cache";
import { apiUrl } from "./api-url";

/**
 * Builds the client of one browser tab or one server render. While rendering, the server calls the API directly; the
 * browser goes through this app's `/api`. The build replaces the conditions, so neither the address nor the name of the
 * admin key reaches the browser.
 */
export function startApiClient(): AdminClient {
  const client = createAdminClient({
    baseUrl: import.meta.env.SSR ? apiUrl() : "/api",
    ...(import.meta.env.SSR ? { headers: (): Record<string, string> => adminHeaders(process.env["ADMIN_API_KEY"]) } : {}),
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
  registerAdminUpdates(client);

  return client;
}
