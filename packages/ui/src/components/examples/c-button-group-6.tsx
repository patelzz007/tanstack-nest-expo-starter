import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { FlipHorizontalIcon, FlipVerticalIcon, RotateCwIcon } from "lucide-react";

export function Pattern(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button variant="outline" size="icon" aria-label="Flip horizontal">
        <FlipHorizontalIcon aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Flip vertical">
        <FlipVerticalIcon aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Rotate clockwise">
        <RotateCwIcon aria-hidden="true" />
      </Button>
    </ButtonGroup>
  );
}
