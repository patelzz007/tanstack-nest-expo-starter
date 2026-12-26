import { Button } from "@repo/ui/components/button";
import { LogOutIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button variant="ghost">
      Logout
      <LogOutIcon aria-hidden="true" />
    </Button>
  );
}
