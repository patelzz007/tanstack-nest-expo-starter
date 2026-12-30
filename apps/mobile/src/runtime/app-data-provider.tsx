import { OfflineProvider } from "@repo/query/offline";
import { type ReactElement, type ReactNode, useState } from "react";

import { useToast } from "../features/toast/facade";
import { createAppClient } from "./app-client";
import { createFailureReport } from "./change-failures";

const STORAGE_FAILED_TITLE = "This phone could not save your data";
const STORAGE_FAILED_MESSAGE = "Changes you make offline may be lost when the app closes. Free up some storage.";

/**
 * Gives every screen the API, the cache that survives a restart and the queue of offline changes. Failures are shown as
 * toasts, so it stands inside the toast provider. The title says which change failed, because a change made offline can
 * be refused long after the person made it.
 */
export function AppDataProvider({ children }: { readonly children: ReactNode }): ReactElement {
  const toast = useToast();
  const [client] = useState(() => {
    let isStorageReported = false;

    return createAppClient({
      onChangeFailed: createFailureReport(toast.error),
      onStorageFailed: (): void => {
        // Every write fails once the storage does. Saying it once is enough.
        if (isStorageReported) return;
        isStorageReported = true;
        toast.warning(STORAGE_FAILED_MESSAGE, { title: STORAGE_FAILED_TITLE });
      },
    });
  });

  return <OfflineProvider client={client}>{children}</OfflineProvider>;
}
