import { Toggle } from "@repo/ui/components/toggle";
import { BookmarkIcon } from "lucide-react";
import * as React from "react";

export function Toggle6Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <Toggle variant="outline" aria-label="Toggle bookmark">
        <BookmarkIcon className="group-aria-pressed/toggle:fill-accent-foreground" />
        Bookmark
      </Toggle>
    </div>
  );
}
