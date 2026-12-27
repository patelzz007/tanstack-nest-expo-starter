import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { XIcon } from "lucide-react";
import * as React from "react";

export function Badge24Example(): React.JSX.Element {
  return (
    <Badge variant="outline">
      <Avatar className="size-3.5">
        <AvatarImage src="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=96&h=96&dpr=2&q=80" />
        <AvatarFallback>AL</AvatarFallback>
      </Avatar>
      Alex
      <Button variant="ghost" size="icon" className="size-3 hover:bg-transparent">
        <XIcon />
      </Button>
    </Badge>
  );
}
