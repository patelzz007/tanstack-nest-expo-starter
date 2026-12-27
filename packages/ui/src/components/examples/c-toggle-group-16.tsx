import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <ToggleGroup defaultValue={["monthly"]} variant="outline" size="lg">
        <ToggleGroupItem value="monthly">Monthly</ToggleGroupItem>
        <ToggleGroupItem value="yearly" className="gap-2">
          Yearly
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">Save 20%</span>
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}
