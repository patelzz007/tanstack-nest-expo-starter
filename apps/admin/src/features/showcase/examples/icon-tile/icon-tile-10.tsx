import { IconTile } from "@repo/ui/components/icon-tile";
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@repo/ui/components/item";
import { FileTextIcon } from "lucide-react";
import * as React from "react";

export function IconTile10Example(): React.JSX.Element {
  return (
    <div className="flex w-full max-w-sm items-center justify-center">
      <Item variant="outline">
        <ItemMedia>
          <IconTile tone="brand" variant="elevated" size="sm" aria-hidden="true">
            <FileTextIcon />
          </IconTile>
        </ItemMedia>
        <ItemContent>
          <ItemTitle>Quarterly report</ItemTitle>
          <ItemDescription>Updated 2 hours ago by Anna</ItemDescription>
        </ItemContent>
      </Item>
    </div>
  );
}
