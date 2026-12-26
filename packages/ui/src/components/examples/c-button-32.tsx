import { Button } from "@repo/ui/components/button";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button variant="outline" aria-invalid="true">
      Invalid Outline
    </Button>
  );
}
