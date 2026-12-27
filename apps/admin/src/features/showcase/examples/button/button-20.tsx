import { Button } from "@repo/ui/components/button";
import { SettingsIcon } from "lucide-react";
import * as React from "react";

export function Button20Example(): React.JSX.Element {
  return (
    <Button variant="ghost">
      <SettingsIcon aria-hidden="true" />
      Settings
    </Button>
  );
}
