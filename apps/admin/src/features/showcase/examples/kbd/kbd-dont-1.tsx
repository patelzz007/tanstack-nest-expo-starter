import { Kbd, KbdGroup } from "@repo/ui/components/kbd";
import * as React from "react";

export function KbdDont1Example(): React.JSX.Element {
  return (
    <KbdGroup>
      <Kbd>⌘</Kbd>
      <Kbd>⇧</Kbd>
      <Kbd>K</Kbd>
    </KbdGroup>
  );
}
