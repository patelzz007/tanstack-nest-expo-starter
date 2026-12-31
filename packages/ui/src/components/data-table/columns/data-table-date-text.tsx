"use client";

// A date cell's text (Phase 0 answer: dates are epoch milliseconds, shown in the viewer's own time zone). The server
// does not know the viewer's time zone or language, and two runtimes' date formats can differ by a character, so the
// server and the hydrating browser both write the instant in ISO 8601 (UTC), which is the same everywhere; right after
// hydration the browser writes it in the viewer's language and time zone. The `<time>` element keeps the ISO instant
// for machines either way, so hydration never mismatches and nothing is guessed on the server.

import { useIsClient } from "@repo/ui/hooks/use-is-client";
import type * as React from "react";

/** The props of `DataTableDateText`. */
export interface DataTableDateTextProps {
  /** The instant, in epoch milliseconds. */
  readonly value: number;
  /** The language to write it in; the viewer's by default. */
  readonly locale?: string;
  /** The time zone to write it in; the viewer's by default. */
  readonly timeZone?: string;
}

/** An instant written in the viewer's language and time zone once in the browser. */
export function DataTableDateText({ value, locale, timeZone }: DataTableDateTextProps): React.JSX.Element {
  const isClient = useIsClient();
  const date = new Date(value);
  const iso = date.toISOString();
  const text = isClient
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
        ...(timeZone === undefined ? {} : { timeZone }),
      }).format(date)
    : iso;
  return <time dateTime={iso}>{text}</time>;
}
