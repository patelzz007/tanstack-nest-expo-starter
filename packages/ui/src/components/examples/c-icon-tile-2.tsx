import { IconTile } from "@repo/ui/components/icon-tile";
import { PackageIcon } from "lucide-react";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <IconTile variant="elevated" aria-hidden="true">
        <PackageIcon />
      </IconTile>
    </div>
  );
}
