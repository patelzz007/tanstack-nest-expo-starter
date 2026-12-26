import { Button } from "@repo/ui/components/button";
import { LogOutIcon } from "lucide-react";

export function Pattern() {
  return (
    <Button variant="ghost">
      Logout
      <LogOutIcon aria-hidden="true" />
    </Button>
  );
}
