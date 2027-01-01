// E1 customer management on a phone (issue #51, PRESETS.md "Mobile showcase"): the records-shaped scenario as cards,
// one customer a card, searched by name or company and narrowed by segment, tier and status. A tap on "Move to Gold"
// changes the customer through a typed command and a pure handler, so the card, the filters and the search follow.

import type { DataTableClientPagination } from "@repo/ui-kit-logic";
import { Badge, type BadgeTone } from "@repo/ui-native/components/badge";
import {
  DataTable,
  type DataTableAction,
  type DataTableBoundAction,
  type DataTableColumn,
  type DataTableFilter,
} from "@repo/ui-native/components/data-table";
import { DataTableCard } from "@repo/ui-native/components/data-table-card";
import { useGridTimeZone } from "@repo/ui-native/lib/grid-time-zone";
import AwardIcon from "lucide-react-native/icons/award";
import * as React from "react";

import { type ExtraCustomer, extraCustomers, extraInstantText, extraMoneyText } from "./data-table-extra-sample";

/** The sample's seed and size: one seed, the same customers on every phone. */
const CUSTOMER_SEED = 0x0e_01;
const CUSTOMER_COUNT = 24;
const PAGE_SIZE = 5;
const SEARCH_KEYS: readonly string[] = ["name", "company"];

/** What a customer's status reads, and its badge's tone. */
const STATUS_LOOK: Readonly<Record<ExtraCustomer["status"], { readonly label: string; readonly tone: BadgeTone }>> = {
  active: { label: "Active", tone: "success" },
  "at-risk": { label: "At risk", tone: "warning" },
  churned: { label: "Churned", tone: "neutral" },
};

/** Moves one customer to a tier. */
export interface MoveCustomerTier {
  readonly kind: "customer.move-tier";
  readonly customerId: string;
  readonly tier: ExtraCustomer["tier"];
}

/** Applies a tier move: the customer with that id gets the tier; every other customer stays the same object. */
export function moveCustomerTier(customers: readonly ExtraCustomer[], command: MoveCustomerTier): ExtraCustomer[] {
  return customers.map((customer: ExtraCustomer): ExtraCustomer =>
    customer.id === command.customerId ? { ...customer, tier: command.tier } : customer,
  );
}

const FILTERS: readonly DataTableFilter[] = [
  {
    key: "segment",
    label: "Segment",
    options: ["Enterprise", "SME", "Consumer", "Partner"].map((value: string) => ({ value, label: value })),
  },
  { key: "tier", label: "Tier", options: ["Gold", "Silver", "Bronze"].map((value: string) => ({ value, label: value })) },
  {
    key: "status",
    label: "Status",
    options: [
      { value: "active", label: "Active" },
      { value: "at-risk", label: "At risk" },
      { value: "churned", label: "Churned" },
    ],
  },
];

const PAGINATION: DataTableClientPagination<ExtraCustomer> = {
  mode: "client",
  getRowId: (row: ExtraCustomer): string => row.id,
};

/** A customer's status as a badge. */
function CustomerStatusBadge({ status }: { readonly status: ExtraCustomer["status"] }): React.JSX.Element {
  const look = STATUS_LOOK[status];
  return <Badge label={look.label} tone={look.tone} variant="light" size="sm" />;
}

/** The columns: what the search, the filters and the sort read. Each customer is drawn as its card. */
export const CUSTOMER_COLUMNS: readonly DataTableColumn<ExtraCustomer>[] = [
  { id: "name", header: "Customer", width: "lg", value: (row: ExtraCustomer): string => row.name },
  { id: "company", header: "Company", width: "lg", value: (row: ExtraCustomer): string => row.company },
  { id: "segment", header: "Segment", value: (row: ExtraCustomer): string => row.segment },
  { id: "tier", header: "Tier", width: "sm", value: (row: ExtraCustomer): string => row.tier },
  {
    id: "status",
    header: "Status",
    value: (row: ExtraCustomer): string => row.status,
  },
  {
    id: "lifetimeValue",
    header: "Lifetime value",
    align: "end",
    value: (row: ExtraCustomer): number => row.lifetimeValue,
  },
  {
    id: "lastOrderAt",
    header: "Last order",
    value: (row: ExtraCustomer): number => row.lastOrderAt,
  },
];

/** Each customer as a card: the name and company, the status, then the figures a call needs. */
function customerCard(timeZone: string): (row: ExtraCustomer, actions: readonly DataTableBoundAction[]) => React.ReactNode {
  return (row: ExtraCustomer, actions: readonly DataTableBoundAction[]): React.ReactNode => (
    <DataTableCard
      title={row.name}
      subtitle={`${row.company} · ${row.state}`}
      badge={<CustomerStatusBadge status={row.status} />}
      fields={[
        { label: "Segment", value: `${row.segment}, ${row.tier}` },
        { label: "Lifetime value", value: extraMoneyText(row.lifetimeValue) },
        { label: "Orders", value: String(row.orders) },
        { label: "Last order", value: extraInstantText(row.lastOrderAt, timeZone) },
        { label: "Account manager", value: row.accountManager },
      ]}
      actions={actions}
    />
  );
}

export function DataTableExtraE01Example(): React.JSX.Element {
  const timeZone = useGridTimeZone();
  const [customers, setCustomers] = React.useState((): readonly ExtraCustomer[] => extraCustomers(CUSTOMER_SEED, CUSTOMER_COUNT));
  const renderCard = React.useMemo(() => customerCard(timeZone), [timeZone]);
  const actions = React.useMemo(
    (): DataTableAction<ExtraCustomer>[] => [
      {
        key: "move-to-gold",
        label: "Move to Gold",
        description: "Give this customer the Gold tier",
        icon: AwardIcon,
        onPress: (row: ExtraCustomer): void => {
          setCustomers((current: readonly ExtraCustomer[]): ExtraCustomer[] =>
            moveCustomerTier(current, { kind: "customer.move-tier", customerId: row.id, tier: "Gold" }),
          );
        },
      },
    ],
    [],
  );
  return (
    <DataTable
      data={customers}
      columns={CUSTOMER_COLUMNS}
      filters={FILTERS}
      searchKeys={SEARCH_KEYS}
      actions={actions}
      renderCard={renderCard}
      pagination={PAGINATION}
      pageSize={PAGE_SIZE}
      title="Customers"
      description="Search by name or company, then narrow by segment, tier and status."
    />
  );
}
