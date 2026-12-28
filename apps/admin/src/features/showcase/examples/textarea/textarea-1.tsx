import { Textarea } from "@repo/ui/components/textarea";
import * as React from "react";

export function Textarea1Example(): React.JSX.Element {
  return (
    <div className="mx-auto w-full max-w-xs">
      <Textarea placeholder="Type your message here…" className="w-full" />
    </div>
  );
}
