import { IconTile } from "@repo/ui/components/icon-tile";
import { FolderIcon } from "lucide-react";
import * as React from "react";

export function IconTile1Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <IconTile variant="outline" tone="brand" aria-hidden="true">
        <FolderIcon />
      </IconTile>
    </div>
  );
}
