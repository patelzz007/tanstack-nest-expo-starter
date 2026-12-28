import { InputGroup, InputGroupAddon, InputGroupInput } from "@repo/ui/components/input-group";
import { Kbd } from "@repo/ui/components/kbd";
import * as React from "react";

export function Kbd4Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center">
      <InputGroup className="max-w-xs">
        <InputGroupInput placeholder="Search…" />
        <InputGroupAddon>
          <Kbd>Space</Kbd>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
