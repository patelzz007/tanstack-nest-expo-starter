import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { Input } from "@repo/ui/components/input";
import * as React from "react";

export function ButtonGroup2Example(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button variant="outline">Button</Button>
      <Input placeholder="Type something here..." />
    </ButtonGroup>
  );
}
