import { Textarea } from "@repo/ui/components/textarea";
import * as React from "react";

export function Textarea2Example(): React.JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xs">
      <Textarea placeholder="Type your message here…" aria-invalid="true" className="w-full" />
    </div>
  );
}
