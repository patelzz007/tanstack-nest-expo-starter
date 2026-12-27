"use client";

import { Calendar } from "@repo/ui/components/calendar";
import { Card, CardContent } from "@repo/ui/components/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { Suspense, useState, useRef, type JSX } from "react";
import type { DropdownNavProps, DropdownProps } from "react-day-picker";
import { z } from "zod";

// It reads the clock while rendering: under Suspense, a prerendered page
// (Next.js Cache Components) leaves it out of the static shell.
export function Pattern(): JSX.Element {
  return (
    <Suspense>
      <CalendarDemo />
    </Suspense>
  );
}

function CalendarDemo() {
  const [today] = useState(() => new Date());
  const [date, setDate] = useState<Date | undefined>(today);

  return (
    <Card className="p-0">
      <CardContent className="p-0">
        <Calendar
          captionLayout="dropdown"
          classNames={{
            month_caption: "mx-0",
          }}
          components={{
            Dropdown: CalendarDropdown,
            DropdownNav: CalendarDropdownNav,
          }}
          defaultMonth={today}
          hideNavigation
          mode="single"
          onSelect={setDate}
          selected={date}
          startMonth={new Date(1980, 6)}
        />
      </CardContent>
    </Card>
  );
}

function CalendarDropdownNav(props: DropdownNavProps): JSX.Element {
  return <div className="flex w-full items-center gap-2">{props.children}</div>;
}

/* react-day-picker listens for a native change event, so the styled Select
   writes its value to a hidden select and lets that emit one. */
function CalendarDropdown(props: DropdownProps): JSX.Element {
  const nativeRef = useRef<HTMLSelectElement>(null);
  const { options = [] } = props;

  const forwardChange = (value: string | null): void => {
    const native = z.instanceof(HTMLSelectElement).parse(nativeRef.current);
    native.value = String(value);
    native.dispatchEvent(new Event("change", { bubbles: true }));
  };

  return (
    <>
      <select ref={nativeRef} onChange={props.onChange} hidden aria-hidden="true" tabIndex={-1}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Select
        items={options.map((option) => ({ value: String(option.value), label: option.label }))}
        onValueChange={forwardChange}
        value={String(props.value)}
      >
        <SelectTrigger className="first:grow" aria-label={props["aria-label"]}>
          <SelectValue>{options.find((option) => option.value === props.value)?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent align="start">
          {options.map((option) => (
            <SelectItem disabled={option.disabled} key={option.value} value={String(option.value)}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
