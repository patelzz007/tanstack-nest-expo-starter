// Extra scenario E1, Customer management (PRESETS.md): a CRM list narrowed by segment, tier and status, each customer
// with their e-mail under their name and a profile that opens below the row. Ticked customers, or every one the filters
// match, move up or down a tier or go to the account manager picked beside the table. A preset per segment, its count
// in its name, narrows the list in one press; the filter builder adds "and / or" rules past the three selects; Views
// keeps the account team's own arrangements by name, in this browser; and Export writes every customer the filters
// match as CSV for a mail-out, through the pretend server, not only the page shown.

import {
  consoleGridWarnings,
  createGridFieldCatalog,
  gridApplied,
  gridRejected,
  type GridBulkActionCommand,
  type GridCommandPort,
  type GridCommandResult,
  type ExportColumnDefinition,
  type GridFieldCatalog,
  type GridFilterPreset,
} from "@repo/ui-kit-logic";
import {
  analyticsCell,
  DataTable,
  detailPanel,
  filterBuilder,
  quickFilters,
  recordsPreset,
  savedViews,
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
  localServerExport,
  resolveBulkTarget,
  rowLookup,
  useScenarioStore,
  type ScenarioStore,
  ExtraScenario,
} from "./data-table-extra-shared";
import { choicePresets, exportingTo, type ExampleExportProps } from "./data-table-scenario-parts";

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

/**
 * The fields the filters, the filter builder and the search read, under the ids of the table's columns: every matching
 * customer is found again from them, for a bulk action and for the export.
 */
export const CUSTOMER_CATALOG: GridFieldCatalog<CustomerRow> = createGridFieldCatalog<CustomerRow>(
  [
    { id: "name", kind: "text", label: "Customer", read: (customer): string => customer.name },
    { id: "company", kind: "text", label: "Company", read: (customer): string => customer.company },
    { id: "segment", kind: "enum", label: "Segment", read: (customer): string => customer.segment },
    { id: "tier", kind: "enum", label: "Tier", read: (customer): string => customer.tier },
    { id: "status", kind: "enum", label: "Status", read: (customer): string => customer.status },
    { id: "accountManager", kind: "text", label: "Account manager", read: (customer): string => customer.accountManager },
    { id: "orders", kind: "number", label: "Orders", read: (customer): number => customer.orders },
    { id: "lastOrderAt", kind: "instant", label: "Last order", read: (customer): number => customer.lastOrderAt },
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

/** The segments, as the segment filter and presets offer them. */
const SEGMENTS: readonly CustomerRow["segment"][] = ["Enterprise", "SME", "Consumer", "Partner"];

/**
 * A preset per segment, its count in its name ("Enterprise (12)"). Nothing here moves a customer to another segment,
 * so the counts are read once.
 */
export function segmentPresets(customers: readonly CustomerRow[]): readonly GridFilterPreset[] {
  return choicePresets(
    "segment",
    SEGMENTS.map((segment) => ({
      value: segment,
      label: `${segment} (${String(customers.filter((customer): boolean => customer.segment === segment).length)})`,
    })),
  );
}

/**
 * How the pretend server writes a customer for a mail-out: the name with the e-mail address beside it, and the
 * lifetime value in ringgit rather than sen.
 */
export const CUSTOMER_EXPORT_COLUMNS: readonly ExportColumnDefinition<CustomerRow>[] = [
  { id: "name", header: "Customer", value: (customer) => `${customer.name} <${customer.email}>` },
  { id: "company", header: "Company", value: (customer) => customer.company },
  { id: "segment", header: "Segment", value: (customer) => customer.segment },
  { id: "tier", header: "Tier", value: (customer) => customer.tier },
  { id: "status", header: "Status", value: (customer) => customer.status },
  { id: "accountManager", header: "Account manager", value: (customer) => customer.accountManager },
  { id: "orders", header: "Orders", type: "number", value: (customer) => customer.orders },
  { id: "lifetimeValue", header: "Lifetime value (MYR)", type: "number", value: (customer) => customer.lifetimeValue / 100 },
  { id: "lastOrderAt", header: "Last order", type: "date", value: (customer) => customer.lastOrderAt },
];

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

/**
 * The table's features: the records preset with the three filters and three bulk actions, a profile per row, the
 * filter builder with the segment presets, the saved views, and the export of every matching customer, saved to
 * `exportSink` when one is given.
 */
function featuresFor(
  store: ScenarioStore<CustomerListState>,
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
  const customerOf = rowLookup((customer: CustomerRow): string => customer.id);
  const port: GridCommandPort<GridBulkActionCommand> = {
    execute: (command): Promise<GridCommandResult> => {
      const outcome = executeCustomerBulk(store.get(), command);
      store.set(outcome.state);
      return Promise.resolve(outcome.result);
    },
  };
  return [
    ...recordsPreset({
      filtering: {
        columns: {
          segment: { kind: "select", label: "Segment", options: choices(SEGMENTS) },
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
    // TODO(#51 follow-up): filterBuilder() has no money kind that reads a typed amount in ringgit against sen, so
    // "lifetime value over RM 10,000" cannot be a condition yet.
    filterBuilder({
      columns: {
        segment: { kind: "enum", options: choices(SEGMENTS) },
        tier: { kind: "enum", options: choices(["Gold", "Silver", "Bronze"]) },
        status: { kind: "enum", options: CUSTOMER_STATUSES },
        orders: { kind: "number" },
        lastOrderAt: { kind: "instant", label: "Last order" },
        accountManager: { kind: "text" },
      },
    }),
    quickFilters({ presets: segmentPresets(store.get().customers), labels: { presets: "Segment" } }),
    savedViews({ gridId: "showcase-data-table-extra-e01" }),
    exportingTo(exportSink, {
      title: "Customers",
      formats: ["csv"],
      serverExport: localServerExport<CustomerRow>({
        rows: (): readonly CustomerRow[] => store.get().customers,
        catalog: CUSTOMER_CATALOG,
        columns: CUSTOMER_EXPORT_COLUMNS,
        rowId: (customer): string => customer.id,
        title: "Customers",
      }),
    }),
  ];
}

const CUSTOMERS: readonly CustomerRow[] = customerManagementDataset.rows().toArray();
const MANAGERS: readonly string[] = managersOf(CUSTOMERS);

/**
 * Extra scenario E1: customers filtered by segment, tier and status, moved between tiers and managers in bulk, with
 * segment presets, a filter builder, saved views and a CSV export of every matching customer.
 */
export function DataTableExtraE01Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  const [store] = React.useState((): ScenarioStore<CustomerListState> =>
    createScenarioStore<CustomerListState>(initialCustomerState(CUSTOMERS)),
  );
  const [features] = React.useState((): readonly DataTableFeature[] => featuresFor(store, exportSink));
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
