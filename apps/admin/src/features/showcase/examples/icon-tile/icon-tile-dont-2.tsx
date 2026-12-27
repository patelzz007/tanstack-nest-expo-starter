import { IconTile } from "@repo/ui/components/icon-tile";
import { Settings2Icon } from "lucide-react";
import * as React from "react";

const ICON_LINK: React.JSX.Element = <a href="#component-icon-tile" aria-label="Icon" />;

export function IconTileDont2Example(): React.JSX.Element {
  return (
    <IconTile
      render={ICON_LINK}
      tone="brand"
      aria-hidden={false}
      className="outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Settings2Icon aria-hidden="true" />
    </IconTile>
  );
}
