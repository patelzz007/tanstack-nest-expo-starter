import { Button } from "@repo/ui/components/button";
import { ButtonGroup } from "@repo/ui/components/button-group";
import { cn } from "@repo/ui/lib/utils";
import { CalendarDaysIcon, CalendarIcon, ClockIcon, SparklesIcon } from "lucide-react";
import type * as React from "react";
import { useCallback, useState } from "react";

interface Interval {
  readonly id: string;
  readonly icon: React.JSX.Element;
}

const intervals: readonly Interval[] = [
  {
    id: "1m",
    icon: <ClockIcon aria-hidden="true" />,
  },
  {
    id: "5m",
    icon: <ClockIcon aria-hidden="true" />,
  },
  {
    id: "1H",
    icon: <ClockIcon aria-hidden="true" />,
  },
  {
    id: "1D",
    icon: <CalendarIcon aria-hidden="true" />,
  },
  {
    id: "1W",
    icon: <CalendarDaysIcon aria-hidden="true" />,
  },
  {
    id: "Auto",
    icon: <SparklesIcon aria-hidden="true" />,
  },
];

interface IntervalButtonProps {
  readonly interval: Interval;
  readonly active: boolean;
  readonly onSelect: (id: string) => void;
}

/** One interval; pressing it makes it the active one. */
function IntervalButton({ interval, active, onSelect }: IntervalButtonProps): React.JSX.Element {
  const handleClick = useCallback((): void => {
    onSelect(interval.id);
  }, [interval.id, onSelect]);

  return (
    <Button
      variant="outline"
      size="sm"
      className={cn("h-7 gap-1.5 px-2.5 text-xs tabular-nums", active ? "bg-muted" : "")}
      aria-pressed={active}
      onClick={handleClick}
    >
      {interval.icon}
      {interval.id}
    </Button>
  );
}

export function ButtonGroup46Example(): React.JSX.Element {
  const [active, setActive] = useState<string>("1H");

  return (
    <ButtonGroup>
      {intervals.map((interval) => (
        <IntervalButton key={interval.id} interval={interval} active={active === interval.id} onSelect={setActive} />
      ))}
    </ButtonGroup>
  );
}
