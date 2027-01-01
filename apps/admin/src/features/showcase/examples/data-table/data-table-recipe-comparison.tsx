import { Badge } from "@repo/ui/components/badge";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { CheckCell, type CheckCellConfig } from "@repo/ui/components/data-table-cells/data-table-cells";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import * as React from "react";
import { z } from "zod";

import { DataTableFrame } from "./data-table-frame";

const planSchema = z.enum(["starter", "team", "business", "enterprise"]);
export type Plan = z.output<typeof planSchema>;

const PLAN_NAMES: Readonly<Record<Plan, string>> = {
  starter: "Starter",
  team: "Team",
  business: "Business",
  enterprise: "Enterprise",
};

/** The plan the page recommends. */
export const RECOMMENDED_PLAN: Plan = "business";

/**
 * The classes that tint one plan's column from its header to its last cell. The table marks every header and cell with
 * `data-column-id`, so the recipe reaches the column without styling each cell. One literal per plan, so the styles
 * are generated for each.
 */
export const HIGHLIGHT_CLASS: Readonly<Record<Plan, string>> = {
  starter: "[&_[data-column-id=starter]]:bg-primary/8",
  team: "[&_[data-column-id=team]]:bg-primary/8",
  business: "[&_[data-column-id=business]]:bg-primary/8",
  enterprise: "[&_[data-column-id=enterprise]]:bg-primary/8",
};

/** One feature row: what each plan offers. `true`/`false` draw a tick or a cross; text is shown as it is. */
interface FeatureRow {
  readonly id: string;
  readonly feature: string;
  readonly plans: Readonly<Record<Plan, boolean | string>>;
}

export const FEATURE_ROWS: readonly FeatureRow[] = [
  { id: "seats", feature: "Seats", plans: { starter: "3", team: "20", business: "100", enterprise: "Unlimited" } },
  { id: "storage", feature: "Storage", plans: { starter: "5 GB", team: "100 GB", business: "1 TB", enterprise: "Custom" } },
  { id: "sso", feature: "Single sign-on", plans: { starter: false, team: false, business: true, enterprise: true } },
  { id: "audit", feature: "Audit log", plans: { starter: false, team: true, business: true, enterprise: true } },
  { id: "api", feature: "API access", plans: { starter: true, team: true, business: true, enterprise: true } },
  {
    id: "support",
    feature: "Support",
    plans: { starter: "Email", team: "Email", business: "Priority", enterprise: "Dedicated manager" },
  },
];

const offeredSchema = z.boolean();

/** A yes or no as the kit's check renderer: an icon and the word for screen readers, in the "included" wording. */
const OFFER_CONFIG: CheckCellConfig = { labels: { yes: "Included", no: "Not included" } };

/** What one plan offers for one feature: a tick or a cross for a yes or no, the text otherwise. */
function OfferCell({ row, offer }: { readonly row: FeatureRow; readonly offer: boolean | string }): React.JSX.Element {
  const flag = offeredSchema.safeParse(offer);
  return flag.success ? <CheckCell row={row} value={flag.data} config={OFFER_CONFIG} /> : <span>{offer}</span>;
}

/** A plan's header; the recommended one says so in words, so the tint is not the only signal. */
function PlanHeader({ plan }: { readonly plan: Plan }): React.JSX.Element {
  if (plan !== RECOMMENDED_PLAN) {
    return <span>{PLAN_NAMES[plan]}</span>;
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-primary">
      {PLAN_NAMES[plan]}
      <Badge variant="primary-light">Recommended</Badge>
    </span>
  );
}

/** The columns for the plans being compared. Built from the choice, so the column list is dynamic. */
export function comparisonColumns(plans: readonly Plan[]): readonly DataTableColumnDef<FeatureRow>[] {
  return [
    { accessorKey: "feature", header: "Feature", size: 180 },
    ...plans.map((plan): DataTableColumnDef<FeatureRow> => ({
      id: plan,
      header: (): React.JSX.Element => <PlanHeader plan={plan} />,
      size: 150,
      cell: ({ row }): React.JSX.Element => <OfferCell row={row.original} offer={row.original.plans[plan]} />,
      meta: { label: PLAN_NAMES[plan], align: "center" },
    })),
  ];
}

/** A feature row's id. */
function getFeatureId(row: FeatureRow): string {
  return row.id;
}

/**
 * Recipe: a comparison table. The plan columns are built from the reader's choice (dynamic columns: a new column list
 * rebuilds the table's columns), and the recommended plan is tinted down its whole column and named in its header.
 */
export function DataTableRecipeComparison(): React.JSX.Element {
  const [plans, setPlans] = React.useState<readonly Plan[]>(planSchema.options);
  const handlePlansChange = React.useCallback((values: string[]): void => {
    const chosen = planSchema.array().safeParse(values);
    // Comparing needs at least one plan; an empty pick keeps the last one.
    if (chosen.success && chosen.data.length > 0) {
      setPlans(planSchema.options.filter((plan) => chosen.data.includes(plan)));
    }
  }, []);

  const columns = React.useMemo((): readonly DataTableColumnDef<FeatureRow>[] => comparisonColumns(plans), [plans]);

  return (
    <DataTableFrame
      title="Compare plans"
      description="Business is the recommended plan."
      actions={
        <ToggleGroup
          multiple
          variant="outline"
          size="sm"
          value={[...plans]}
          onValueChange={handlePlansChange}
          aria-label="Plans to compare"
        >
          {planSchema.options.map((plan) => (
            <ToggleGroupItem key={plan} value={plan}>
              {PLAN_NAMES[plan]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      }
    >
      <DataTable
        data={FEATURE_ROWS}
        columns={columns}
        getRowId={getFeatureId}
        aria-label="Compare plans"
        className={HIGHLIGHT_CLASS[RECOMMENDED_PLAN]}
      />
    </DataTableFrame>
  );
}
