import { Button } from "@repo/ui/components/button";
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from "@repo/ui/components/popover";
import * as React from "react";

export function PopoverDont1Example(): React.JSX.Element {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>?</PopoverTrigger>
      <PopoverContent className="w-56">
        <PopoverHeader>
          <PopoverTitle>This button exports the report.</PopoverTitle>
        </PopoverHeader>
      </PopoverContent>
    </Popover>
  );
}
