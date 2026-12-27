import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar";
import { Spinner } from "@repo/ui/components/spinner";
import { useEffect, useState } from "react";

export function Pattern(): React.JSX.Element {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const interval = setInterval(() => setLoading((prev) => !prev), 2000); // Toggle loading state every 2 seconds
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="relative">
      <Avatar>
        <AvatarImage src="https://github.com/shadcn.png" alt="@shadcn" />
        <AvatarFallback>CN</AvatarFallback>
      </Avatar>
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center rounded-full bg-background/60">
          <Spinner className="text-primary" />
        </div>
      )}
    </div>
  );
}
