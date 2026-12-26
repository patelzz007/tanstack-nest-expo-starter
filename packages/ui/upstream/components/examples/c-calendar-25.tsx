'use client';

import { Button } from '@repo/ui/components/button';
import { Calendar } from '@repo/ui/components/calendar';
import { Card, CardContent } from '@repo/ui/components/card';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/components/popover';
import { cn } from 'cn';
import { format } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { type DateRange } from 'react-day-picker';

export function Pattern() {
  const id = useId();
  const [date, setDate] = useState<DateRange | undefined>();

  return (
    <Popover>
      <PopoverTrigger
        id={id}
        render={<Button className="group/pick-date w-60 justify-between" variant="outline" />}
      >
        <span className={cn('truncate', !date && 'text-muted-foreground')}>
          {date?.from ? (
            date.to ? (
              <>
                {format(date.from, 'LLL dd, y')} - {format(date.to, 'LLL dd, y')}
              </>
            ) : (
              format(date.from, 'LLL dd, y')
            )
          ) : (
            'Pick a date range'
          )}
        </span>
        <CalendarIcon
          aria-hidden="true"
          className="shrink-0 text-muted-foreground/80 transition-colors group-hover:text-foreground"
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Card className="p-0">
          <CardContent className="p-0">
            <Calendar mode="range" selected={date} onSelect={setDate} numberOfMonths={2} />
          </CardContent>
        </Card>
      </PopoverContent>
    </Popover>
  );
}
