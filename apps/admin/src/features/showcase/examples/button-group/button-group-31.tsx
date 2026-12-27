import { Button } from "@repo/ui/components/button";
import { ButtonGroup, ButtonGroupText } from "@repo/ui/components/button-group";
import { Share2Icon } from "lucide-react";
import * as React from "react";

export function ButtonGroup31Example(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button size="sm" className="border-primary">
        <Share2Icon />
        Share
      </Button>
      <ButtonGroupText className="bg-transparent px-2 text-muted-foreground">128 Shares</ButtonGroupText>
    </ButtonGroup>
  );
}
