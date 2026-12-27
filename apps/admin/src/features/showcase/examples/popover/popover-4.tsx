import { Button } from "@repo/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/popover";
import * as React from "react";

export function Popover4Example(): React.JSX.Element {
  return (
    <div className="flex items-center justify-center gap-2">
      <Popover>
        <PopoverTrigger render={<Button variant="outline" size="sm" />}>Start</PopoverTrigger>
        <PopoverContent align="start" className="w-auto">
          <p>Aligned to start</p>
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger render={<Button variant="outline" size="sm" />}>Center</PopoverTrigger>
        <PopoverContent align="center" className="w-auto">
          <p>Aligned to center</p>
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger render={<Button variant="outline" size="sm" />}>End</PopoverTrigger>
        <PopoverContent align="end" className="w-auto">
          <p>Aligned to end</p>
        </PopoverContent>
      </Popover>
    </div>
  );
}
