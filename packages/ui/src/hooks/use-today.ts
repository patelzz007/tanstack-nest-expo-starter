import { TZDate } from "@date-fns/tz";
import { addDays, startOfDay } from "date-fns";
import * as React from "react";

/** Midnight that began the current day, in `timeZone` or else in the local zone. */
const currentDay = (timeZone: string | undefined): Date => startOfDay(timeZone ? new TZDate(Date.now(), timeZone) : new Date());

/**
 * The start of the current day, re-rendering the caller when the day changes.
 * Reading it during render is safe: the value only changes at midnight.
 */
export function useToday(timeZone?: string): Date {
  const subscribe = React.useCallback(
    (onChange: () => void): (() => void) => {
      let timer = 0;
      const waitForMidnight = (): void => {
        const midnight = addDays(currentDay(timeZone), 1);
        timer = window.setTimeout(() => {
          onChange();
          waitForMidnight();
        }, midnight.getTime() - Date.now());
      };
      waitForMidnight();
      return () => window.clearTimeout(timer);
    },
    [timeZone],
  );
  const snapshot = (): number => currentDay(timeZone).getTime();

  return new Date(React.useSyncExternalStore(subscribe, snapshot, snapshot));
}
