import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { PlusIcon, MinusIcon } from "lucide-react";

export function Pattern(): React.JSX.Element {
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
