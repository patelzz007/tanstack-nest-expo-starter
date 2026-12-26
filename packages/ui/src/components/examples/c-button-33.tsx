import { Button } from "@repo/ui/components/button";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button variant="ghost" aria-invalid="true">
      Invalid Ghost
    </Button>
  );
}
