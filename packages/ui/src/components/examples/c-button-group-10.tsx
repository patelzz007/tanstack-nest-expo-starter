import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";

export function Pattern(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button variant="outline" size="sm">
        <ArrowLeftIcon aria-hidden="true" />
        Previous
      </Button>
      <Button variant="outline" size="sm">
        1
      </Button>
      <Button variant="outline" size="sm">
        2
      </Button>
      <Button variant="outline" size="sm">
        3
      </Button>
      <Button variant="outline" size="sm">
        Next
        <ArrowRightIcon aria-hidden="true" />
      </Button>
    </ButtonGroup>
  );
}
