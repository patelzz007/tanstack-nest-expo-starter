import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import * as React from "react";

export function ButtonGroupDont1Example(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button variant="outline">Print</Button>
      <Button variant="outline">Sign out</Button>
    </ButtonGroup>
  );
}
