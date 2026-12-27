import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { HeartIcon } from "lucide-react";
import * as React from "react";

export function ButtonGroup8Example(): React.JSX.Element {
  return (
    <ButtonGroup>
      <Button variant="outline">
        <HeartIcon aria-hidden="true" />
        Like
      </Button>
      <Button variant="outline" className="w-12" render={<span />} nativeButton={false}>
        1.2K
      </Button>
    </ButtonGroup>
  );
}
