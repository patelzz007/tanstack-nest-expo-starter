import { Trace, TraceDescription, TraceIcon, TraceLine, TraceTitle } from "@repo/ui/components/trace";
import { CircleXIcon } from "lucide-react";
import * as React from "react";

export function TraceDo1Example(): React.JSX.Element {
  return (
    <Trace className="w-full max-w-md text-sm">
      <TraceLine>
        <TraceIcon>
          <CircleXIcon aria-hidden="true" className="text-destructive" />
        </TraceIcon>
        <TraceTitle>pnpm lint failed with 1 error</TraceTitle>
        <TraceDescription>4s</TraceDescription>
      </TraceLine>
    </Trace>
  );
}
