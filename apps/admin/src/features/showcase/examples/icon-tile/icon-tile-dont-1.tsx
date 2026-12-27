import { IconTile } from "@repo/ui/components/icon-tile";
import { ArrowDownLeftIcon } from "lucide-react";
import * as React from "react";

export function IconTileDont1Example(): React.JSX.Element {
  return (
    <div className="flex items-center gap-3 text-sm">
      <IconTile tone="red" aria-hidden="true">
        <ArrowDownLeftIcon />
      </IconTile>
      Payment received
    </div>
  );
}
