import { IconTile } from "@repo/ui/components/icon-tile";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center gap-3">
      <IconTile variant="elevated" className="text-xs font-medium">
        AK
      </IconTile>
      <IconTile variant="outline" radius="full" className="text-xs font-medium text-muted-foreground">
        12
      </IconTile>
    </div>
  );
}
