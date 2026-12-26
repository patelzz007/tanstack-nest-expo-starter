import { Button } from "@repo/ui/components/button";
import { MailIcon } from "lucide-react";
import type { ReactElement } from "react";

export function Pattern(): ReactElement {
  return (
    <Button>
      <MailIcon aria-hidden="true" />
      Login with Email
    </Button>
  );
}
