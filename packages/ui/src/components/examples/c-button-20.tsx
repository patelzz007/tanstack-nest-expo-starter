import { Button } from "@repo/ui/components/button";
import { SettingsIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button variant="ghost">
      <SettingsIcon aria-hidden="true" />
      Settings
    </Button>
  );
}
