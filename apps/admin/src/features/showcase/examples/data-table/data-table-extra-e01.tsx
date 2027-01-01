// Extra scenario E1, Customer management (PRESETS.md): a CRM list narrowed by segment, tier and status, each customer
// with their e-mail under their name and a profile that opens below the row. Ticked customers, or every one the filters
// match, move up or down a tier or go to the account manager picked beside the table. A preset per segment, its count
// in its name, narrows the list in one press; the filter builder adds "and / or" rules past the three selects; Views
// keeps the account team's own arrangements by name, in this browser; and Export writes every customer the filters
// match as CSV for a mail-out, not only the page shown. The API (`/showcase-datasets/customer-management`, #51) sorts,
// filters, searches, pages and counts the customers, finds the ones a bulk action reaches, and keeps their changes.

import { type CustomerRow, CustomerRowSchema } from "@repo/contracts/showcase";
import type { ExportColumnDefinition, GridBulkActionCommand, GridCommandPort, GridFilterPreset } from "@repo/ui-kit-logic";
import {
  analyticsCell,
  DataTable,
  DataTableChoice,
  detailPanel,
  filterBuilder,
  quickFilters,
  recordsPreset,
  savedViews,
  type DataTableChoiceOption,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridQueryPort,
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
import { ArrowDownIcon, ArrowUpIcon, UserRoundCheckIcon } from "lucide-react";
import * as React from "react";

import {
  type ShowcaseRowChangeInput,
  useShowcaseDatasetFacets,
  useShowcaseDatasetSource,
} from "@/features/showcase/application/showcase-dataset-source";

import {
  countsOf,
  EXTRA_CURRENCY,
  ExtraScenario,
  latestValue,
  servedBulkPort,
  sourceExport,
  useExtraKpis,
  useFacetCounts,
  useRowChanges,
  type FacetCounts,
  type Latest,
  type PlannedChanges,
  type RowChangesCommand,
  type UniformChange,
} from "./data-table-extra-shared";
import { choicePresets, exportingTo, type ExampleExportProps } from "./data-table-scenario-parts";

/** The dataset the list reads: 120 customers. */
export const CUSTOMERS_DATASET = "customer-management";

/** A customer's tier. */
export type CustomerTier = CustomerRow["tier"];

const TIER_UP: Readonly<Record<CustomerTier, CustomerTier>> = { Bronze: "Silver", Silver: "Gold", Gold: "Gold" };
const TIER_DOWN: Readonly<Record<CustomerTier, CustomerTier>> = { Bronze: "Bronze", Silver: "Bronze", Gold: "Silver" };

/** The tier one step up (`1`) or down (`-1`), or the same tier at either end. */
export function shiftTier(tier: CustomerTier, step: 1 | -1): CustomerTier {
  return step === 1 ? TIER_UP[tier] : TIER_DOWN[tier];
}

/** The account managers, by name, as the API counts them across every customer. */
export function managersOf(counts: FacetCounts): readonly string[] {
  return [...countsOf(counts, "accountManager").keys()].toSorted((left, right): number => left.localeCompare(right, "en"));
}

/** What a tier change sets on a customer, or `null` when it would not change them (or is no tier change). */
export function customerChangeOf(customer: CustomerRow, actionId: string): Readonly<Record<string, string>> | null {
  if (actionId !== "promote" && actionId !== "demote") return null;
  const tier = shiftTier(customer.tier, actionId === "promote" ? 1 : -1);
  return tier === customer.tier ? null : { tier };
}

/**
 * The one change an assignment makes to every customer it reaches, the same for each, so the API finds them itself;
 * `null` for a tier change, which differs by customer.
 */
export function uniformCustomerChange(command: GridBulkActionCommand, assignee: string): UniformChange | null {
  return command.actionId === "assign" ? { where: null, changes: { accountManager: assignee } } : null;
}

const TIER_ACTIONS: ReadonlySet<string> = new Set(["promote", "demote"]);

/**
 * The changes a bulk command makes to the customers it reaches, as the API holds them: each one the action changes,
 * whatever its version (the last write wins). An unknown action, or one that changes nobody, is refused.
 */
export function planCustomerBulk(customers: readonly CustomerRow[], command: GridBulkActionCommand): PlannedChanges {
  if (!TIER_ACTIONS.has(command.actionId)) return { ok: false, reason: "The customer list has no such action." };
  const changes = customers.flatMap((customer): ShowcaseRowChangeInput[] => {
    const change = customerChangeOf(customer, command.actionId);
    return change === null ? [] : [{ datasetId: CUSTOMERS_DATASET, rowId: customer.id, changes: change, version: null }];
  });
  return changes.length === 0 ? { ok: false, reason: "None of these customers would change." } : { ok: true, changes };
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
 * A preset per segment, its count in its name ("Enterprise (12)") once the API has counted them, its name alone
 * before. Nothing here moves a customer to another segment, so the counts are read once.
 */
export function segmentPresets(counts: FacetCounts): readonly GridFilterPreset[] {
  const bySegment = countsOf(counts, "segment");
  const labelOf = (segment: string): string =>
    counts.size === 0 ? segment : `${segment} (${String(bySegment.get(segment) ?? 0)})`;
  return choicePresets(
    "segment",
    SEGMENTS.map((segment) => ({ value: segment, label: labelOf(segment) })),
  );
}

/**
 * How the export writes a customer for a mail-out: the name with the e-mail address beside it, and the lifetime value
 * in ringgit rather than sen.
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
    cell: analyticsCell(cellRenderer<CustomerRow, "currency">("currency", { currency: EXTRA_CURRENCY })),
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
        <CurrencyCell row={customer} value={customer.lifetimeValue} config={{ currency: EXTRA_CURRENCY }} />
      </Detail>
      <Detail label="Last order">
        <DateCell row={customer} value={customer.lastOrderAt} config={{ style: "dateTime" }} />
      </Detail>
    </dl>
  );
}

/** A row's panel: the customer's profile, or nothing for a row that is not a customer. */
export function customerPanel<TRow>(original: TRow): React.ReactNode {
  const customer = CustomerRowSchema.safeParse(original);
  return customer.success ? <CustomerProfile customer={customer.data} /> : null;
}

/** What the table's features act through. */
interface CustomerWiring {
  readonly source: GridQueryPort<CustomerRow>;
  readonly changes: GridCommandPort<RowChangesCommand>;
  /** The manager "Assign manager" gives customers now; read when the action runs. */
  readonly assignee: () => string;
  readonly counts: FacetCounts;
  readonly exportSink: ExampleExportProps["exportSink"];
}

/**
 * The table's features: the records preset with the three filters and three bulk actions (sent to the API), a profile
 * per row, the filter builder with the segment presets, the saved views, and the export of every matching customer,
 * saved to `exportSink` when one is given.
 */
function featuresFor({ source, changes, assignee, counts, exportSink }: CustomerWiring): readonly DataTableFeature[] {
  const port = servedBulkPort<CustomerRow>({
    datasetId: CUSTOMERS_DATASET,
    source,
    changes,
    idOf: (customer): string => customer.id,
    uniform: (command): UniformChange | null => uniformCustomerChange(command, assignee()),
    plan: (customers, command): PlannedChanges => planCustomerBulk(customers, command),
  });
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
    detailPanel({ render: (row): React.ReactNode => customerPanel(row.original) }),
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
    quickFilters({ presets: segmentPresets(counts), labels: { presets: "Segment" } }),
    savedViews({ gridId: "showcase-data-table-extra-e01" }),
    exportingTo(exportSink, {
      title: "Customers",
      formats: ["csv"],
      serverExport: sourceExport<CustomerRow>({
        source,
        columns: CUSTOMER_EXPORT_COLUMNS,
        rowId: (customer): string => customer.id,
        title: "Customers",
      }),
    }),
  ];
}

/** The fields the segment presets and the manager list count. */
const COUNTED_FIELDS: readonly string[] = ["segment", "accountManager"];

/**
 * Extra scenario E1: customers filtered by segment, tier and status, moved between tiers and managers in bulk, with
 * segment presets, a filter builder, saved views and a CSV export of every matching customer.
 */
export function DataTableExtraE01Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  const source = useShowcaseDatasetSource(CUSTOMERS_DATASET, CustomerRowSchema);
  const facets = useShowcaseDatasetFacets(CUSTOMERS_DATASET);
  const changes = useRowChanges();
  const kpis = useExtraKpis(CUSTOMERS_DATASET);
  const counts = useFacetCounts(facets, COUNTED_FIELDS);
  const managers = React.useMemo(
    (): readonly DataTableChoiceOption[] =>
      managersOf(counts).map((manager): DataTableChoiceOption => ({ value: manager, label: manager })),
    [counts],
  );
  const [picked, setPicked] = React.useState<string | null>(null);
  const assignee = picked ?? managers.at(0)?.value ?? "";
  // The bulk port runs long after a render, so it reads the manager picked then from this box.
  const [latest] = React.useState((): Latest<string> => latestValue(assignee));
  React.useEffect((): void => {
    latest.write(assignee);
  }, [latest, assignee]);
  const features = React.useMemo(
    (): readonly DataTableFeature[] =>
      featuresFor({ source, changes, counts, exportSink, assignee: (): string => latest.read() }),
    [source, changes, counts, exportSink, latest],
  );
  const assigneeId = React.useId();
  return (
    <ExtraScenario
      kpis={kpis}
      kpiLabel="Key figures of the customers"
      actions={
        <div className="flex items-center gap-2">
          <Label htmlFor={assigneeId}>Manager to assign</Label>
          <DataTableChoice
            id={assigneeId}
            className="min-w-40"
            value={assignee}
            options={managers}
            onPick={(manager: DataTableChoiceOption): void => {
              setPicked(manager.value);
            }}
          />
        </div>
      }
    >
      <DataTable
        // A table reads its features once: it starts again when the counts for the presets arrive, before anyone acts.
        key={counts.size === 0 ? "counting" : "counted"}
        source={source}
        columns={COLUMNS}
        getRowId={(customer): string => customer.id}
        aria-label="Customers"
        features={features}
      />
    </ExtraScenario>
  );
}
