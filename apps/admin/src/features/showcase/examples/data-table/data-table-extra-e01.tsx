// Extra scenario E1, Customer management (PRESETS.md): a CRM list narrowed by segment, tier and status, each customer
// with their e-mail under their name and a profile that opens below the row. Ticked customers, or every one the filters
// match, move up or down a tier or go to the account manager picked beside the table.

import {
  consoleGridWarnings,
  createGridFieldCatalog,
  gridApplied,
  gridRejected,
  type GridBulkActionCommand,
  type GridCommandPort,
  type GridCommandResult,
  type GridFieldCatalog,
} from "@repo/ui-kit-logic";
import {
  analyticsCell,
  DataTable,
  detailPanel,
  recordsPreset,
  type DataTableColumnDef,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import {
  AvatarCell,
  cellRenderer,
  CurrencyCell,
  DateCell,
  StatusCell,
  type StatusCellOption,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { Label } from "@repo/ui/components/label";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/native-select";
import { ArrowDownIcon, ArrowUpIcon, UserRoundCheckIcon } from "lucide-react";
import * as React from "react";

import { customerManagementDataset, SAMPLE_CURRENCY, type CustomerRow } from "@/features/showcase/sample-data/data-grid";

import {
  createScenarioStore,
  resolveBulkTarget,
  rowLookup,
  useScenarioStore,
  type ScenarioStore,
  ExtraScenario,
} from "./data-table-extra-shared";

/** A customer's tier. */
export type CustomerTier = CustomerRow["tier"];

const TIER_UP: Readonly<Record<CustomerTier, CustomerTier>> = { Bronze: "Silver", Silver: "Gold", Gold: "Gold" };
const TIER_DOWN: Readonly<Record<CustomerTier, CustomerTier>> = { Bronze: "Bronze", Silver: "Bronze", Gold: "Silver" };

/** The tier one step up (`1`) or down (`-1`), or the same tier at either end. */
export function shiftTier(tier: CustomerTier, step: 1 | -1): CustomerTier {
  return step === 1 ? TIER_UP[tier] : TIER_DOWN[tier];
}

/** The customer list: the customers, and the account manager "Assign manager" gives them. */
export interface CustomerListState {
  readonly customers: readonly CustomerRow[];
  readonly assignee: string;
}

/** The account managers, by name. */
export function managersOf(customers: readonly CustomerRow[]): readonly string[] {
  return [...new Set(customers.map((customer): string => customer.accountManager))].toSorted((left, right): number =>
    left.localeCompare(right, "en"),
  );
}

/** The list as it starts: every customer, with the first manager by name picked for "Assign manager". */
export function initialCustomerState(customers: readonly CustomerRow[]): CustomerListState {
  return { customers, assignee: managersOf(customers).at(0) ?? "" };
}

/** A customer after a bulk action, or the same customer when the action does not change them. */
export function applyCustomerAction(customer: CustomerRow, actionId: string, assignee: string): CustomerRow {
  if (actionId === "promote" || actionId === "demote") {
    const tier = shiftTier(customer.tier, actionId === "promote" ? 1 : -1);
    return tier === customer.tier ? customer : { ...customer, tier };
  }
  return customer.accountManager === assignee ? customer : { ...customer, accountManager: assignee };
}

/** The fields the filters and the search read, under the ids of the table's columns. */
export const CUSTOMER_CATALOG: GridFieldCatalog<CustomerRow> = createGridFieldCatalog<CustomerRow>(
  [
    { id: "name", kind: "text", label: "Customer", read: (customer): string => customer.name },
    { id: "company", kind: "text", label: "Company", read: (customer): string => customer.company },
    { id: "segment", kind: "enum", label: "Segment", read: (customer): string => customer.segment },
    { id: "tier", kind: "enum", label: "Tier", read: (customer): string => customer.tier },
    { id: "status", kind: "enum", label: "Status", read: (customer): string => customer.status },
    { id: "accountManager", kind: "text", label: "Account manager", read: (customer): string => customer.accountManager },
  ],
  consoleGridWarnings,
);

const CUSTOMER_ACTIONS: ReadonlySet<string> = new Set(["promote", "demote", "assign"]);

/** The list after a bulk command, and the grid's answer. A refused command leaves the list as it was. */
export function executeCustomerBulk(
  state: CustomerListState,
  command: GridBulkActionCommand,
): { readonly state: CustomerListState; readonly result: GridCommandResult } {
  if (!CUSTOMER_ACTIONS.has(command.actionId)) {
    return { state, result: gridRejected(command.commandId, "The customer list has no such action.") };
  }
  const resolved = resolveBulkTarget(state.customers, command.target, CUSTOMER_CATALOG, (customer): string => customer.id);
  if (!resolved.ok) {
    return { state, result: gridRejected(command.commandId, resolved.reason) };
  }
  const chosen = new Set(resolved.ids);
  const customers = state.customers.map((customer): CustomerRow =>
    chosen.has(customer.id) ? applyCustomerAction(customer, command.actionId, state.assignee) : customer,
  );
  if (customers.every((customer, index): boolean => customer === state.customers.at(index))) {
    return { state, result: gridRejected(command.commandId, "None of these customers would change.") };
  }
  return { state: { ...state, customers }, result: gridApplied(command.commandId) };
}

/** The statuses, with their words and tones. */
export const CUSTOMER_STATUSES: readonly StatusCellOption[] = [
  { value: "active", label: "Active", tone: "success" },
  { value: "at-risk", label: "At risk", tone: "warning" },
  { value: "churned", label: "Churned", tone: "muted" },
];

/** A tier's badge colour. */
export function tierVariant(tier: CustomerTier): "yellow" | "secondary" | "orange" {
  if (tier === "Gold") {
    return "yellow";
  }
  return tier === "Silver" ? "secondary" : "orange";
}

/** The choices of a select filter, each value its own words. */
function choices(values: readonly string[]): readonly { readonly value: string; readonly label: string }[] {
  return values.map((value): { readonly value: string; readonly label: string } => ({ value, label: value }));
}

const COLUMNS: readonly DataTableColumnDef<CustomerRow>[] = [
  {
    accessorKey: "name",
    header: "Customer",
    cell: analyticsCell(cellRenderer<CustomerRow, "avatar">("avatar", { descriptionFor: (customer): string => customer.email })),
  },
  { accessorKey: "company", header: "Company", size: 240 },
  {
    accessorKey: "segment",
    header: "Segment",
    cell: analyticsCell(cellRenderer<CustomerRow, "badge">("badge", { variant: "outline" })),
  },
  {
    accessorKey: "tier",
    header: "Tier",
    cell: analyticsCell(
      cellRenderer<CustomerRow, "badge">("badge", {
        variantFor: (customer): "yellow" | "secondary" | "orange" => tierVariant(customer.tier),
      }),
    ),
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: analyticsCell(cellRenderer<CustomerRow, "status">("status", { options: CUSTOMER_STATUSES })),
  },
  {
    accessorKey: "accountManager",
    header: "Account manager",
    cell: analyticsCell(cellRenderer<CustomerRow, "avatar">("avatar", {})),
  },
  {
    accessorKey: "orders",
    header: "Orders",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<CustomerRow, "number">("number", {})),
  },
  {
    accessorKey: "lifetimeValue",
    header: "Lifetime value",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<CustomerRow, "currency">("currency", { currency: SAMPLE_CURRENCY })),
  },
  {
    accessorKey: "lastOrderAt",
    header: "Last order",
    cell: analyticsCell(cellRenderer<CustomerRow, "date">("date", { mode: "relative" })),
  },
];

/** One line of a profile: a label and its value. */
function Detail({ label, children }: { readonly label: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

/** A customer's profile, as their row's panel shows it. */
export function CustomerProfile({ customer }: { readonly customer: CustomerRow }): React.JSX.Element {
  return (
    <dl className="grid grid-cols-2 gap-4 p-2 sm:grid-cols-4">
      <Detail label="E-mail">{customer.email}</Detail>
      <Detail label="Company">{`${customer.company}, ${customer.state}`}</Detail>
      <Detail label="Segment and tier">{`${customer.segment}, ${customer.tier}`}</Detail>
      <Detail label="Status">
        <StatusCell row={customer} value={customer.status} config={{ options: CUSTOMER_STATUSES }} />
      </Detail>
      <Detail label="Account manager">
        <AvatarCell row={customer} value={customer.accountManager} config={{}} />
      </Detail>
      <Detail label="Customer since">
        <DateCell row={customer} value={customer.signedUpOn} config={{ dateOnly: true, style: "fullDate" }} />
      </Detail>
      <Detail label="Lifetime value">
        <CurrencyCell row={customer} value={customer.lifetimeValue} config={{ currency: SAMPLE_CURRENCY }} />
      </Detail>
      <Detail label="Last order">
        <DateCell row={customer} value={customer.lastOrderAt} config={{ style: "dateTime" }} />
      </Detail>
    </dl>
  );
}

/** A row's panel: the customer's profile, or nothing for a row the list no longer holds. */
export function customerPanel(customer: CustomerRow | undefined): React.ReactNode {
  return customer === undefined ? null : <CustomerProfile customer={customer} />;
}

/** The table's features: the records preset with the three filters and three bulk actions, and a profile per row. */
function featuresFor(store: ScenarioStore<CustomerListState>): readonly DataTableFeature[] {
  const customerOf = rowLookup((customer: CustomerRow): string => customer.id);
  const port: GridCommandPort<GridBulkActionCommand> = {
    execute: (command): Promise<GridCommandResult> => {
      const outcome = executeCustomerBulk(store.get(), command);
      store.set(outcome.state);
      return Promise.resolve(outcome.result);
    },
  };
  return [
    // TODO(#51 wiring): quickFilters() (with filterBuilder()) — segment tiles (Enterprise, SME, Consumer, Partner) with their counts.
    // TODO(#51 wiring): filterBuilder() — "and / or" conditions past the three selects, such as lifetime value over RM 10,000.
    // TODO(#51 wiring): savedViews() — the account team's own filters and columns, kept by name.
    // TODO(#51 wiring): exporting() — the customers the filters match, as CSV for a mail-out.
    ...recordsPreset({
      filtering: {
        columns: {
          segment: { kind: "select", label: "Segment", options: choices(["Enterprise", "SME", "Consumer", "Partner"]) },
          tier: { kind: "select", label: "Tier", options: choices(["Gold", "Silver", "Bronze"]) },
          status: { kind: "select", label: "Status", options: CUSTOMER_STATUSES },
        },
      },
      pagination: { pageSizes: [10, 25, 50] },
      bulkActions: {
        port,
        actions: [
          { id: "promote", label: "Move up a tier", icon: <ArrowUpIcon /> },
          { id: "demote", label: "Move down a tier", icon: <ArrowDownIcon /> },
          { id: "assign", label: "Assign manager", icon: <UserRoundCheckIcon /> },
        ],
      },
    }),
    detailPanel({
      render: (row): React.ReactNode => customerPanel(customerOf(store.get().customers, row.id)),
    }),
  ];
}

const CUSTOMERS: readonly CustomerRow[] = customerManagementDataset.rows().toArray();
const MANAGERS: readonly string[] = managersOf(CUSTOMERS);

/** Extra scenario E1: customers filtered by segment, tier and status, moved between tiers and managers in bulk. */
export function DataTableExtraE01Example(): React.JSX.Element {
  const [store] = React.useState((): ScenarioStore<CustomerListState> =>
    createScenarioStore<CustomerListState>(initialCustomerState(CUSTOMERS)),
  );
  const [features] = React.useState((): readonly DataTableFeature[] => featuresFor(store));
  const state = useScenarioStore(store);
  const assigneeId = React.useId();
  return (
    <ExtraScenario
      kpis={customerManagementDataset.kpis(state.customers)}
      kpiLabel="Key figures of the customers"
      actions={
        <div className="flex items-center gap-2">
          <Label htmlFor={assigneeId}>Manager to assign</Label>
          <NativeSelect
            id={assigneeId}
            size="sm"
            value={state.assignee}
            onChange={(event): void => {
              store.set({ ...store.get(), assignee: event.target.value });
            }}
          >
            {MANAGERS.map((manager): React.JSX.Element => (
              <NativeSelectOption key={manager} value={manager}>
                {manager}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      }
    >
      <DataTable
        data={state.customers}
        columns={COLUMNS}
        getRowId={(customer): string => customer.id}
        aria-label="Customers"
        features={features}
      />
    </ExtraScenario>
  );
}
