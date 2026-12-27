import { Button } from "@repo/ui/components/button";
import { ButtonGroup, ButtonGroupText } from "@repo/ui/components/button-group";
import { StarIcon } from "lucide-react";
import * as React from "react";

export function ButtonGroup30Example(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button size="sm" variant="default" aria-label="Following 2.4k" className="border-primary">
        <StarIcon />
        Star
      </Button>
      <ButtonGroupText className="border-primary">2.4k</ButtonGroupText>
    </ButtonGroup>
  );
}
