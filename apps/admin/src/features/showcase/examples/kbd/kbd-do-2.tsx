import { Kbd, KbdGroup } from "@repo/ui/components/kbd";
import * as React from "react";

export function KbdDo2Example(): React.JSX.Element {
  return (
    <KbdGroup aria-label="Control Shift P">
      <Kbd>Ctrl</Kbd>
      <Kbd>Shift</Kbd>
      <Kbd>P</Kbd>
    </KbdGroup>
  );
}
