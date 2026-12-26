'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@repo/ui/components/avatar';
import { Button } from '@repo/ui/components/button';
import { toast } from 'sonner';

export function Pattern() {
  const showToast = () => {
    toast.custom(() => (
      <div className="flex w-[356px] items-start gap-3 rounded-md border border-transparent bg-invert p-4 text-invert-foreground shadow-lg">
        <Avatar className="size-9 shrink-0 border border-border/10">
          <AvatarImage
            src="https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=96&h=96&dpr=2&q=80"
            alt="Sarah Chen"
          />
          <AvatarFallback>SC</AvatarFallback>
        </Avatar>
        <div className="flex flex-1 flex-col gap-1">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Sarah Chen</p>
            <span className="text-xs text-invert-foreground/40">Just now</span>
          </div>
          <p className="text-sm text-invert-foreground/70">
            Invited you to collaborate on &quot;Design System v2&quot;
          </p>
          <div className="mt-2 flex gap-2">
            <Button
              size="xs"
              variant="outline"
              className="border-border/10 bg-background/10 text-invert-foreground"
              onClick={() => toast.dismiss()}
            >
              Decline
            </Button>
            <Button
              size="xs"
              className="border-blue-800 bg-blue-500 text-white hover:border-blue-900 hover:bg-blue-600"
              onClick={() => toast.dismiss()}
            >
              Accept
            </Button>
          </div>
        </div>
      </div>
    ));
  };

  return (
    <div className="flex items-center justify-center">
      <Button onClick={showToast} variant="outline" className="w-fit">
        Invert Invite Toast
      </Button>
    </div>
  );
}
