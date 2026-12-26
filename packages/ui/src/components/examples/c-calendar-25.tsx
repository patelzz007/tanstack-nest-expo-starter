"use client"

import { useId, useState, type JSX } from "react"
import { format } from "date-fns"
import { type DateRange } from "react-day-picker"

import { cn } from "cn"
import { Button } from "@repo/ui/components/button"
import { Calendar } from "@repo/ui/components/calendar"
import { Card, CardContent } from "@repo/ui/components/card"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/components/popover"
import { CalendarIcon } from "lucide-react"

export function Pattern(): JSX.Element {
  const id = useId()
  const [date, setDate] = useState<DateRange | undefined>()

  return (
    <Popover>
      <PopoverTrigger
        id={id}
        render={
          <Button
            className="group/pick-date w-60 justify-between"
            variant="outline"
          />
        }
      >
        <span className={cn("truncate", !date && "text-muted-foreground")}>
          {date?.from ? (
            date.to ? (
              <>
                {format(date.from, "LLL dd, y")} -{" "}
                {format(date.to, "LLL dd, y")}
              </>
            ) : (
              format(date.from, "LLL dd, y")
            )
          ) : (
            "Pick a date range"
          )}
        </span>
        <CalendarIcon aria-hidden="true" className="text-muted-foreground/80 group-hover:text-foreground shrink-0 transition-colors" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Card className="p-0">
          <CardContent className="p-0">
            <Calendar
              mode="range"
              selected={date}
              onSelect={setDate}
              numberOfMonths={2}
            />
          </CardContent>
        </Card>
      </PopoverContent>
    </Popover>
  )
}