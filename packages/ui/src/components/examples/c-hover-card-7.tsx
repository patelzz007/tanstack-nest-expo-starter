"use client";

import { TZDate } from "@date-fns/tz";
import { Badge } from "@repo/ui/components/badge";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@repo/ui/components/hover-card";
import { Separator } from "@repo/ui/components/separator";
import { format, formatDistanceToNow } from "date-fns";
import { Suspense, useEffect, useState } from "react";

// It reads the clock while rendering: under Suspense, a prerendered page
// (Next.js Cache Components) leaves it out of the static shell.
export function Pattern(): React.JSX.Element {
  return (
    <Suspense>
      <HoverCardDemo />
    </Suspense>
  );
}

function HoverCardDemo() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Static reference time for the "last deployed" example
  const referenceTime = new Date(now.getTime() - 1000 * 60 * 120); // 2 hours ago
  // `format` prints a plain Date in local time; this one prints in UTC.
  const referenceInUtc = new TZDate(referenceTime.getTime(), "UTC");

  return (
    <div className="flex min-h-[100px] items-center justify-center">
      <p className="text-sm text-muted-foreground">
        Last deployed{" "}
        <HoverCard>
          <HoverCardTrigger
            delay={100}
            closeDelay={100}
            className="cursor-default text-foreground underline decoration-dashed decoration-1 underline-offset-4"
          >
            {formatDistanceToNow(referenceTime, { addSuffix: true })}
          </HoverCardTrigger>
          <HoverCardContent className="w-78 p-0">
            <p className="px-2 py-1 font-medium text-foreground">{formatDistanceToNow(referenceTime, { addSuffix: true })}</p>
            <Separator />
            <div className="px-2 py-1.5">
              <table>
                <tbody>
                  <tr>
                    <td className="pr-4 pb-1.5">
                      <Badge variant="outline">UTC</Badge>
                    </td>
                    <td className="pr-6 pb-1.5">{format(referenceInUtc, "MMM d, yyyy")}</td>
                    <td className="pb-1.5 text-muted-foreground">{format(referenceInUtc, "hh:mm:ss a")}</td>
                  </tr>
                  <tr>
                    <td className="pr-4">
                      <span className="rounded bg-muted px-1.5 py-0.5 font-medium">
                        {new Intl.DateTimeFormat().resolvedOptions().timeZone.split("/").pop()?.replace("_", " ") || "Local"}
                      </span>
                    </td>
                    <td className="pr-6">{format(now, "MMM d, yyyy")}</td>
                    <td className="w-28 text-muted-foreground">{format(now, "hh:mm:ss a")}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </HoverCardContent>
        </HoverCard>{" "}
        by CI/CD pipeline.
      </p>
    </div>
  );
}
