import { StatCard } from "@repo/ui/components/stat-card";
import { BanknoteIcon } from "lucide-react";
import * as React from "react";

export function StatCardDont1Example(): React.JSX.Element {
  return <StatCard label="Revenue today" value="4210.5" hint="12 orders" icon={<BanknoteIcon />} tone="green" />;
}
