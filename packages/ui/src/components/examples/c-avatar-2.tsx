import { Avatar, AvatarFallback } from "@repo/ui/components/avatar";
import { UserIcon } from "lucide-react";

export function Pattern(): React.JSX.Element {
  return (
    <div className="flex items-center gap-2">
      <Avatar>
        <AvatarFallback>AJ</AvatarFallback>
      </Avatar>
      <Avatar>
        <AvatarFallback>
          <UserIcon className="size-4" aria-hidden="true" />
        </AvatarFallback>
      </Avatar>
    </div>
  );
}
