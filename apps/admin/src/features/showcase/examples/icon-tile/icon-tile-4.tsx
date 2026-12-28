import { IconTile, type IconTileVariant } from "@repo/ui/components/icon-tile";
import { PackageIcon } from "lucide-react";
import * as React from "react";

const variants: readonly IconTileVariant[] = ["outline", "elevated", "soft", "solid", "frame"];

export function IconTile4Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center gap-4">
      {variants.map((variant) => (
        <IconTile tone="brand" key={variant} variant={variant} aria-hidden="true">
          <PackageIcon />
        </IconTile>
      ))}
    </div>
  );
}
