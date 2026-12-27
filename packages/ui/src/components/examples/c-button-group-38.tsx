import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { SkipBackIcon, PlayIcon, SkipForwardIcon } from "lucide-react";

export function Pattern(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button variant="outline" size="icon" aria-label="Skip back">
        <SkipBackIcon aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Play">
        <PlayIcon aria-hidden="true" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Skip forward">
        <SkipForwardIcon aria-hidden="true" />
      </Button>
    </ButtonGroup>
  );
}
