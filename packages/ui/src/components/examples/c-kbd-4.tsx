import { InputGroup, InputGroupAddon, InputGroupInput } from "@repo/ui/components/input-group";
import { Kbd } from "@repo/ui/components/kbd";
import type { JSX } from "react";

export function Pattern(): JSX.Element {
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
