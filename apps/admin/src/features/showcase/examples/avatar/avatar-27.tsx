import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar";
import { Button } from "@repo/ui/components/button";
import * as React from "react";

export function Avatar27Example(): React.JSX.Element {
  return (
    <Button size="sm" className="gap-1 rounded-full pl-0.5">
      <Avatar className="size-6 border border-primary">
        <AvatarImage src="https://github.com/shadcn.png" alt="@shadcn" />
        <AvatarFallback>CH</AvatarFallback>
      </Avatar>
      <span className="text-xs">@shadcn</span>
    </Button>
  );
}
