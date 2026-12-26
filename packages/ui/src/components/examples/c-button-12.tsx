import { Button } from "@repo/ui/components/button";
import { ArrowRightIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button>
      Get Started
      <ArrowRightIcon aria-hidden="true" />
    </Button>
  );
}
