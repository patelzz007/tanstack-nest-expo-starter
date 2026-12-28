import { KpiStatCard, type KpiChange } from "@repo/ui/components/kpi-stat-card";
import { ReceiptIcon } from "lucide-react";
import * as React from "react";

const REFUNDS_UP: KpiChange = { status: "change", direction: "up", sentiment: "positive", label: "+18.0%" };

export function KpiStatCardDont1Example(): React.JSX.Element {
  return (
    <KpiStatCard
      label="Refunds"
      value="RM 1,940"
      change={REFUNDS_UP}
      comparisonLabel="vs last month"
      icon={ReceiptIcon}
      iconTone="green"
    />
  );
}
