// E1 customer management on a phone (issue #51, PRESETS.md "Mobile showcase"): the records-shaped scenario as cards,
// one customer a card, searched by name or company and narrowed by segment, tier and status. A tap on "Move to Gold"
// is a typed command, whose pure handler makes the change the API (`mobile-customers`) is sent; the API sorts,
// filters, searches and pages the customers, so the card, the filters and the search follow what it holds.

import type { ShowcaseCellValue } from "@repo/contracts";
import { MobileCustomerRowSchema } from "@repo/contracts/showcase/mobile";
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

import { useToast } from "../../../../providers/toast";
import { changeShowcaseRows, useShowcaseTable } from "../showcase-table-source";
import { type ExtraCustomer, extraInstantText, extraMoneyText } from "./data-table-extra-sample";

const CUSTOMERS_DATASET = "mobile-customers";
const PAGE_SIZE = 5;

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

/** The change a tier move makes: the customer's tier. */
export function tierChange(command: MoveCustomerTier): Readonly<Record<string, ShowcaseCellValue>> {
  return { tier: command.tier };
}

/** A customer's id, which the table tracks rows by. */
function customerId(row: ExtraCustomer): string {
  return row.id;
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
  const toast = useToast();
  const { source, facets, commands } = useShowcaseTable(CUSTOMERS_DATASET, MobileCustomerRowSchema);
  const renderCard = React.useMemo(() => customerCard(timeZone), [timeZone]);
  const actions = React.useMemo(
    (): DataTableAction<ExtraCustomer>[] => [
      {
        key: "move-to-gold",
        label: "Move to Gold",
        description: "Give this customer the Gold tier",
        icon: AwardIcon,
        onPress: (row: ExtraCustomer): void => {
          const command: MoveCustomerTier = { kind: "customer.move-tier", customerId: row.id, tier: "Gold" };
          void changeShowcaseRows(commands, [command.customerId], tierChange(command)).then((applied: boolean): void => {
            if (!applied) {
              toast.error("Nothing was changed. Try again.", { title: `${row.name} stays ${row.tier}` });
            }
          });
        },
      },
    ],
    [commands, toast],
  );
  return (
    <DataTable
      source={source}
      getRowId={customerId}
      facets={facets}
      columns={CUSTOMER_COLUMNS}
      filters={FILTERS}
      searchable
      actions={actions}
      renderCard={renderCard}
      pageSize={PAGE_SIZE}
      title="Customers"
      description="Search by name, company or account manager, then narrow by segment, tier and status."
    />
  );
}
