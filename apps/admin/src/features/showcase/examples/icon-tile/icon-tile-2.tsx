import { IconTile } from "@repo/ui/components/icon-tile";
import { PackageIcon } from "lucide-react";
import * as React from "react";

export function IconTile2Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <IconTile tone="brand" variant="elevated" aria-hidden="true">
        <PackageIcon />
      </IconTile>
    </div>
  );
}
