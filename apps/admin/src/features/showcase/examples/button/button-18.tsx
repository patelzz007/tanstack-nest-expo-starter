import { Button } from "@repo/ui/components/button";
import { PlusIcon } from "lucide-react";
import * as React from "react";

export function Button18Example(): React.JSX.Element {
  return (
    <Button variant="outline">
      <PlusIcon aria-hidden="true" />
      Add Item
    </Button>
  );
}
