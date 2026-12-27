import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import { ArrowUpIcon, ArrowDownIcon } from "lucide-react";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <ToggleGroup defaultValue={["asc"]} variant="outline" size="sm">
        <ToggleGroupItem value="asc" aria-label="Sort ascending">
          <ArrowUpIcon />
          Ascending
        </ToggleGroupItem>
        <ToggleGroupItem value="desc" aria-label="Sort descending">
          <ArrowDownIcon />
          Descending
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}
