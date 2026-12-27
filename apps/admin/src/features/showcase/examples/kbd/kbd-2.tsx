import { Kbd, KbdGroup } from "@repo/ui/components/kbd";
import * as React from "react";

export function Kbd2Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <KbdGroup>
        <Kbd>Ctrl</Kbd>
        <Kbd>Shift</Kbd>
        <Kbd>P</Kbd>
      </KbdGroup>
    </div>
  );
}
