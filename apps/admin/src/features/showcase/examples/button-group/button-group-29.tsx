import { Button } from "@repo/ui/components/button";
import { ButtonGroup, ButtonGroupText } from "@repo/ui/components/button-group";
import { UserPlusIcon } from "lucide-react";
import * as React from "react";

export function ButtonGroup29Example(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button size="sm" variant="outline">
        <UserPlusIcon aria-hidden="true" />
        Follow
      </Button>
      <ButtonGroupText className="text-muted-foreground">2.4k followers</ButtonGroupText>
    </ButtonGroup>
  );
}
