import { Toggle } from "@repo/ui/components/toggle";
import { BoldIcon, ItalicIcon } from "lucide-react";
import * as React from "react";

export function Toggle2Example(): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Toggle variant="outline" aria-label="Toggle italic">
        <ItalicIcon />
        Italic
      </Toggle>
      <Toggle variant="outline" aria-label="Toggle bold">
        <BoldIcon />
        Bold
      </Toggle>
    </div>
  );
}
