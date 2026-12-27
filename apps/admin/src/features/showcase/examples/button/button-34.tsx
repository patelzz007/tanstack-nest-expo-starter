import { Button } from "@repo/ui/components/button";
import { MailIcon } from "lucide-react";
import * as React from "react";

export function Button34Example(): React.JSX.Element {
  return (
    <Button>
      <MailIcon aria-hidden="true" />
      Login with Email
    </Button>
  );
}
