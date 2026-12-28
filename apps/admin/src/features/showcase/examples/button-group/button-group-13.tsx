import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { MinusIcon, PlusIcon } from "lucide-react";
import * as React from "react";

export function ButtonGroup13Example(): React.JSX.Element {
  return (
    <ButtonGroup orientation="vertical">
      <Button variant="outline" size="icon" aria-label="Add">
        <PlusIcon aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Subtract">
        <MinusIcon aria-hidden="true" />
      </Button>
    </ButtonGroup>
  );
}
