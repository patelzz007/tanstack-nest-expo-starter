"use client"

import { useState } from "react"
import {
  DateSelector,
  type DateSelectorValue,
} from "@repo/ui/components/date-selector"
import { format } from "date-fns"

import { Card, CardContent } from "@repo/ui/components/card"

// Dates are formatted before serializing: `JSON.stringify` calls `toJSON` ahead
// of any replacer, which would only ever see UTC strings.
function formatDay(date: Date | undefined) {
  return date && format(date, "MM/dd/yyyy")
}

export function Pattern(): React.JSX.Element {
  const [value, setValue] = useState<DateSelectorValue | undefined>()

  return (
    <div className="flex w-full flex-col items-center gap-5">
      <Card className="p-0">
        <CardContent className="p-3">
          <DateSelector
            value={value}
            onChange={setValue}
            label="Due date"
            inputHint="Try: 2025, Q4, 05/10/2025"
          />
        </CardContent>
      </Card>

      {value ? (
        <pre className="bg-muted w-full overflow-auto rounded-md p-3 font-mono text-xs md:w-[500px]">
          {JSON.stringify(
            {
              ...value,
              startDate: formatDay(value.startDate),
              endDate: formatDay(value.endDate),
            },
            null,
            2
          )}
        </pre>
      ) : (
        <div className="text-muted-foreground text-sm">
          No value selected. Select a date to see the debug information.
        </div>
      )}
    </div>
  )
}