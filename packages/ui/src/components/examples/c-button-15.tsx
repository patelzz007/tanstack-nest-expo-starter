import { Button } from "@repo/ui/components/button";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return <Button aria-invalid="true">Invalid State</Button>;
}
