import { adminHeaders } from "@repo/contracts/admin";
import { type AdminClient, createAdminClient } from "@repo/query/admin";
import { toastMessage } from "@repo/ui/components/toast";

import { registerAdminUpdates, registerTodoUpdates } from "../features/todos/application/todo-cache";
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
  registerTodoUpdates(client);
  registerAdminUpdates(client);

  return client;
}
