import { Button } from "@repo/ui/components/button";
import * as React from "react";

export function Button32Example(): React.JSX.Element {
  return (
    <Button variant="outline" aria-invalid="true">
      Invalid Outline
    </Button>
  );
}
