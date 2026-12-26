"use client"

import { Suspense, useState, type JSX } from "react"
import type { DateRange } from "react-day-picker"

import { Calendar } from "@repo/ui/components/calendar"
import { Card, CardContent } from "@repo/ui/components/card"

const now = new Date()
const year = now.getFullYear()
const month = now.getMonth()
const endOfMonth = new Date(year, month + 1, 0).getDate()

const from = new Date(year, month, Math.min(6, endOfMonth))
const to = new Date(year, month, Math.min(18, endOfMonth))

// It reads the clock while rendering: under Suspense, a prerendered page
// (Next.js Cache Components) leaves it out of the static shell.
export function Pattern(): JSX.Element {
  return (
    <Suspense>
      <CalendarDemo />
    </Suspense>
  )
}

function CalendarDemo() {
  const [date, setDate] = useState<DateRange | undefined>({
    from,
    to,
  })

  return (
    <Card className="p-0">
      <CardContent className="p-0">
        <Calendar
          mode="range"
          numberOfMonths={2}
          onSelect={setDate}
          selected={date}
        />
      </CardContent>
    </Card>
  )
}