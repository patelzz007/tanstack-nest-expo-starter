'use client';

import { Button } from '@repo/ui/components/button';
import { Calendar } from '@repo/ui/components/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/components/popover';
import { cn } from 'cn';
import { format } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import { useId, useState } from 'react';

export function Pattern() {
  const id = useId();
  const [date, setDate] = useState<Date | undefined>();

  return (
    <Popover>
      <PopoverTrigger
        id={id}
        render={<Button className="group/pick-date w-60 justify-between" variant="outline" />}
      >
        <span className={cn('truncate', !date && 'text-muted-foreground')}>
          {date ? format(date, 'PPP') : 'Pick a date'}
        </span>
        <CalendarIcon
          aria-hidden="true"
          className="opacity-60 transition-opacity group-hover/pick-date:opacity-100"
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar mode="single" onSelect={setDate} selected={date} />
      </PopoverContent>
    </Popover>
  );
}
