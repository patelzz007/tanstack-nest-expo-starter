import { KpiStatCard, type KpiChange } from "@repo/ui/components/kpi-stat-card";
import { ReceiptIcon } from "lucide-react";
import * as React from "react";

const NEW_METRIC: KpiChange = { status: "noPrevious", label: "New this period" };

export function KpiStatCardDo2Example(): React.JSX.Element {
  return <KpiStatCard label="Referrals" value="214" change={NEW_METRIC} icon={ReceiptIcon} iconTone="violet" />;
}
