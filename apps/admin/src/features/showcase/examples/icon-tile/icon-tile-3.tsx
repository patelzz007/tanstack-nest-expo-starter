import { IconTile } from "@repo/ui/components/icon-tile";
import { LayoutDashboardIcon } from "lucide-react";
import * as React from "react";

export function IconTile3Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <IconTile tone="brand" variant="frame" aria-hidden="true">
        <LayoutDashboardIcon />
      </IconTile>
    </div>
  );
}
