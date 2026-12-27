import { Button } from "@repo/ui/components/button";
import { SendIcon } from "lucide-react";
import * as React from "react";

export function Button31Example(): React.JSX.Element {
  return (
    <Button size="lg">
      Send Message
      <SendIcon aria-hidden="true" />
    </Button>
  );
}
