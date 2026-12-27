import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";

export function Pattern(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button variant="outline">Button</Button>
      <Button variant="outline">Another Button</Button>
    </ButtonGroup>
  );
}
