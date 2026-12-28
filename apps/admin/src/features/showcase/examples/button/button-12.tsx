import { Button } from "@repo/ui/components/button";
import { ArrowRightIcon } from "lucide-react";
import * as React from "react";

export function Button12Example(): React.JSX.Element {
  return (
    <Button>
      Get Started
      <ArrowRightIcon aria-hidden="true" />
    </Button>
  );
}
