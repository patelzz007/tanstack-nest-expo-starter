import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar";
import { Button } from "@repo/ui/components/button";
import * as React from "react";

export function Avatar26Example(): React.JSX.Element {
  return (
    <Button variant="outline" size="sm" className="gap-1 rounded-full pl-0.5">
      <Avatar className="size-6 border-2 border-background">
        <AvatarImage src="https://github.com/shadcn.png" alt="@shadcn" />
        <AvatarFallback>CH</AvatarFallback>
      </Avatar>
      <span className="text-xs">@shadcn</span>
    </Button>
  );
}
