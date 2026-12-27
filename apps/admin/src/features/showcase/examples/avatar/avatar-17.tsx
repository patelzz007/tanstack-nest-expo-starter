import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar";
import * as React from "react";

export function Avatar17Example(): React.JSX.Element {
  return (
    <Avatar>
      <AvatarImage src="https://github.com/shadcn.png" alt="@shadcn" className="grayscale" />
      <AvatarFallback>CN</AvatarFallback>
    </Avatar>
  );
}
