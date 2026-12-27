import { IconTile } from "@repo/ui/components/icon-tile";
import { FolderIcon } from "lucide-react";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <IconTile variant="outline" aria-hidden="true">
        <FolderIcon />
      </IconTile>
    </div>
  );
}
