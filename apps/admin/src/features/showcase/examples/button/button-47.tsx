import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import * as React from "react";

export function Button47Example(): React.JSX.Element {
  return (
    <Button aria-label="Updates (new)">
      Updates
      <Badge variant="success" size="xs" aria-hidden="true">
        New
      </Badge>
    </Button>
  );
}
