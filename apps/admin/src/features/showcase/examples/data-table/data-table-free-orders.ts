// The orders the free examples list (extra scenario E2's dataset): read page by page from the API
// (`/showcase-datasets/order-management`, #51), which sorts, filters, searches and pages them.

import { type OrderRow, OrderRowSchema } from "@repo/contracts/showcase";
import type { GridQueryPort } from "@repo/ui/components/data-table";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

/** The orders' dataset: 80 orders. */
export const FREE_ORDERS = "order-management";

/** The orders as a server source. */
export function useFreeOrders(): GridQueryPort<OrderRow> {
  return useShowcaseDatasetSource(FREE_ORDERS, OrderRowSchema);
}
