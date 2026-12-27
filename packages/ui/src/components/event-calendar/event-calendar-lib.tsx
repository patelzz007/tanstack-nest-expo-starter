import { TZDate } from "@date-fns/tz";
import { expandRecurrence } from "@repo/ui/components/event-calendar/event-calendar-recurrence";
import type {
  CalendarEvent,
  CalendarView,
  EventCalendarDateRange,
  EventCalendarOccurrence,
  EventCalendarOffDaysConfig,
  EventCalendarResource,
  EventCalendarSegment,
} from "@repo/ui/components/event-calendar/event-calendar-types";
import type { DataObject } from "@repo/ui/lib/types";
import {
  addDays,
  addMinutes,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  differenceInMinutes,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";

type WeekStartsOn = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Packing-effective minimum in minutes so tiny events do not stack invisibly. */
const MIN_PACK_SLOT = 30;

/** The instant re-expressed in the display time zone (TZDate extends Date). */
function toZoned(date: Date, timeZone: string): TZDate {
  return new TZDate(date.getTime(), timeZone);
}

/** Zoned midnight of the day containing the instant. */
function zonedStartOfDay(date: Date, timeZone: string): TZDate {
  return startOfDay(toZoned(date, timeZone));
}

/** Stable per-day key in the display time zone. */
function getDayKey(date: Date, timeZone: string): string {
  return format(toZoned(date, timeZone), "yyyy-MM-dd");
}

/**
 * When the day after `day` starts. A day on from a day's own start is not always
 * it: where the clocks change at midnight, that day starts at 1:00.
 */
function zonedNextDay(day: Date, timeZone: string): TZDate {
  return zonedStartOfDay(addDays(toZoned(day, timeZone), 1), timeZone);
}

/** Day length in minutes; 1380/1500 on DST transition days - never assume 1440. */
function getDayTotalMinutes(dayStart: Date, timeZone: string): number {
  return differenceInMinutes(zonedNextDay(dayStart, timeZone), dayStart);
}

/**
 * What the clock shows at `date`, in minutes from the midnight that opens
 * `day`; the next midnight is 1440, however long the day really lasts. The time
 * grid is laid out on this clock: its rows and labels are the same seven days a
 * week, so an event placed by the minutes gone since midnight stands an hour
 * off them on the day the clocks change.
 */
function getClockMinutes(date: Date, day: Date, timeZone: string): number {
  const at = toZoned(date, timeZone);
  const from = toZoned(day, timeZone);
  return (
    (Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()) -
      Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) /
    60000
  );
}

/**
 * The way back: when `day`'s clock shows `minutes`. A time it shows twice (the
 * hour a fall-back repeats) is the one on `near`'s side of the change, the
 * first unless told otherwise; a time it never shows (the hour a spring-forward
 * skips) comes as long after the gap as it is into it.
 */
function dateAtClockMinutes(day: Date, minutes: number, timeZone: string, near: Date = addDays(day, -1)): Date {
  const read = (date: Date) => getClockMinutes(date, day, timeZone);
  const from = toZoned(new Date(Math.floor(near.getTime() / 60000) * 60000), timeZone);
  const guess = addMinutes(from, minutes - read(from));
  // off by the change where one lies between the two
  const shifted = addMinutes(guess, minutes - read(guess));
  return read(shifted) === minutes || shifted > guess ? shifted : guess;
}

/**
 * The rows from `start` to `end`: between the two times the clock shows. An
 * event of the hour a fall-back repeats can end at or before the time it began;
 * it takes as many as it really lasts.
 */
function getClockWindow(start: Date, end: Date, day: Date, timeZone: string): [from: number, to: number] {
  const from = getClockMinutes(start, day, timeZone);
  const to = getClockMinutes(end, day, timeZone);
  return [from, to > from ? to : from + differenceInMinutes(end, start)];
}

/**
 * The slot between two of `day`'s clock times. Both ends of one in the hour a
 * spring-forward skips come after the gap, where it keeps its length.
 */
function getClockSlot(day: Date, from: number, to: number, timeZone: string): { start: Date; end: Date } {
  const start = dateAtClockMinutes(day, from, timeZone);
  const end = dateAtClockMinutes(day, to, timeZone);
  return { start, end: end > start ? end : addMinutes(start, to - from) };
}

function snapMinutes(minutes: number, snap: number): number {
  return Math.round(minutes / snap) * snap;
}

interface ViewRangeOptions {
  timeZone: string;
  weekStartsOn: WeekStartsOn;
  dayCount: number;
  agendaDayCount: number;
  fixedWeeks: boolean;
}

interface ViewDateRanges {
  visibleRange: EventCalendarDateRange;
  activeRange: EventCalendarDateRange;
}

/**
 * The start of the day `count` days on. A day that starts at 1:00 (see
 * zonedNextDay) would otherwise end a range at 1:00 too, an hour into a day the
 * view does not show.
 */
function startOfDayAfter(day: Date, count: number): Date {
  return startOfDay(addDays(day, count));
}

function getViewDateRange(view: CalendarView, date: Date, opts: ViewRangeOptions): ViewDateRanges {
  const { timeZone, weekStartsOn, dayCount, agendaDayCount, fixedWeeks } = opts;
  const zoned = toZoned(date, timeZone);

  if (view === "month") {
    const activeStart = startOfMonth(zoned);
    const activeEnd = startOfMonth(addMonths(zoned, 1));
    const visibleStart = startOfWeek(activeStart, { weekStartsOn });
    const visibleEnd = fixedWeeks
      ? startOfDayAfter(visibleStart, 42)
      : startOfDayAfter(startOfWeek(addDays(activeEnd, -1), { weekStartsOn }), 7);
    return {
      activeRange: { start: activeStart, end: activeEnd },
      visibleRange: { start: visibleStart, end: visibleEnd },
    };
  }

  if (view === "week") {
    const start = startOfWeek(zoned, { weekStartsOn });
    const range = { start, end: startOfDayAfter(start, 7) };
    return { activeRange: range, visibleRange: range };
  }

  if (view === "day" || view === "resource") {
    const start = startOfDay(zoned);
    const range = { start, end: startOfDayAfter(start, 1) };
    return { activeRange: range, visibleRange: range };
  }

  if (view === "days") {
    const start = startOfDay(zoned);
    const range = { start, end: startOfDayAfter(start, Math.max(1, dayCount)) };
    return { activeRange: range, visibleRange: range };
  }

  // agenda
  const start = startOfDay(zoned);
  const range = { start, end: startOfDayAfter(start, Math.max(1, agendaDayCount)) };
  return { activeRange: range, visibleRange: range };
}

/** Day of month of the last day of the month containing the zoned date. */
function lastDayOfZonedMonth(date: Date): number {
  return addDays(startOfMonth(addMonths(date, 1)), -1).getDate();
}

/** The anchor date stepped one period forward or backward for the view. */
function stepDate(
  view: CalendarView,
  date: Date,
  direction: 1 | -1,
  opts: Pick<ViewRangeOptions, "timeZone" | "dayCount" | "agendaDayCount">,
): Date {
  const zoned = toZoned(date, opts.timeZone);
  if (view === "month") {
    const stepped = addMonths(zoned, direction);
    // addMonths clamps the day down into a shorter month and never restores
    // it, so next-then-prev from the 31st would leave the anchor on the 28th.
    // Sticking a month end to the target month's end keeps stepping
    // invertible, which matters because the anchor is what day and week view
    // open on after a month navigation.
    if (zoned.getDate() !== lastDayOfZonedMonth(zoned)) return stepped;
    return addDays(stepped, lastDayOfZonedMonth(stepped) - stepped.getDate());
  }
  if (view === "week") return addWeeks(zoned, direction);
  if (view === "day" || view === "resource") return addDays(zoned, direction);
  if (view === "days") return addDays(zoned, direction * Math.max(1, opts.dayCount));
  return addDays(zoned, direction * Math.max(1, opts.agendaDayCount));
}

function rangesIntersect(a: EventCalendarDateRange, b: EventCalendarDateRange): boolean {
  return a.start < b.end && a.end > b.start;
}

function eventsOverlap(a: { start: Date; end: Date }, b: { start: Date; end: Date }): boolean {
  return a.start < b.end && a.end > b.start;
}

/** The rows a timed segment fills on its day; none runs past the last midnight. */
function segmentRows(start: Date, end: Date, day: Date, timeZone: string): { startMin: number; endMin: number } {
  const [from, to] = getClockWindow(start, end, day, timeZone);
  return { startMin: from, endMin: Math.min(to, 1440) };
}

/**
 * The one canonical multi-day segmentation. Splits an occurrence into per-day
 * segments clamped to the range. Rules (unit-tested in M1): exclusive end - an
 * event ending exactly at zoned midnight emits NO segment for that day;
 * zero-duration events emit one min-height segment; allDay occurrences walk
 * the same absolute instants as timed ones and only drop startMin/endMin, so
 * their bounds have to already BE display-zone midnights (see
 * CalendarEvent.allDay) or the bar paints on the wrong days.
 */
function segmentOccurrence<TData extends object>(
  occurrence: EventCalendarOccurrence<TData>,
  range: EventCalendarDateRange,
  timeZone: string,
): EventCalendarSegment<TData>[] {
  const occStart = occurrence.start;
  const occEnd = occurrence.end;
  const isZeroLength = occEnd.getTime() === occStart.getTime();

  const clampStart = occStart > range.start ? occStart : range.start;
  const clampEnd = occEnd < range.end ? occEnd : range.end;
  if (clampEnd < clampStart) return [];
  if (clampEnd.getTime() === clampStart.getTime() && !isZeroLength) return [];

  const segments: EventCalendarSegment<TData>[] = [];
  let cursor = zonedStartOfDay(clampStart, timeZone);

  // A zero-length occurrence has nothing to walk, yet still gets one segment.
  // Every other iteration has a non-empty overlap with its day, as the clamped
  // range starts no earlier than the cursor's day and ends after the cursor.
  do {
    const next = zonedNextDay(cursor, timeZone);
    const segStart = clampStart > cursor ? clampStart : cursor;
    const segEnd = clampEnd < next ? clampEnd : next;

    const isStart = segStart.getTime() === occStart.getTime();
    const isEnd = segEnd.getTime() === occEnd.getTime();
    segments.push({
      occurrence,
      day: cursor,
      isStart,
      isEnd,
      continuesBefore: !isStart,
      continuesAfter: !isEnd,
      ...(occurrence.allDay ? { startMin: undefined, endMin: undefined } : segmentRows(segStart, segEnd, cursor, timeZone)),
    });
    if (isZeroLength) break;
    cursor = next;
  } while (cursor < clampEnd);

  return segments;
}

/** True when the occurrence should render as a bar (all-day row / month lanes). */
function isBarOccurrence<TData extends object>(occurrence: EventCalendarOccurrence<TData>, timeZone?: string): boolean {
  return occurrence.allDay || spansMultipleDays(occurrence, timeZone);
}

function spansMultipleDays(occ: { start: Date; end: Date }, timeZone?: string): boolean {
  // An event ending exactly at the next midnight is still single-day
  // (exclusive end), so compare against a strictly-later instant. The
  // yardstick is the length of the day the event starts on, never a flat 24h:
  // a fall-back day is 25h long, and a 00:00-to-00:00 shift on it is still one
  // calendar day that belongs in the hour track, not in the all-day row.
  // Without a display zone the dates answer in their own frame (TZDate) or in
  // the host zone.
  const dayStart = startOfDay(timeZone ? toZoned(occ.start, timeZone) : occ.start);
  const nextDayStart = startOfDay(addDays(dayStart, 1));
  return occ.end.getTime() - occ.start.getTime() > nextDayStart.getTime() - dayStart.getTime();
}

/** A timed segment's minute range; one without minutes sits at the day start. */
function segmentMinutes<TData extends object>(segment: EventCalendarSegment<TData>): { startMin: number; endMin: number } {
  const startMin = segment.startMin ?? 0;
  return { startMin, endMin: segment.endMin ?? startMin };
}

/** Where packing put a segment; an unpacked one takes the full width. */
function segmentColumns<TData extends object>(
  segment: EventCalendarSegment<TData>,
): { column: number; columnCount: number; columnSpan: number } {
  return {
    column: segment.column ?? 0,
    columnCount: segment.columnCount ?? 1,
    columnSpan: segment.columnSpan ?? 1,
  };
}

/**
 * Google-style overlap packing for one day's timed segments.
 * Mutates column/columnCount/columnSpan on the segments, in place.
 * z resolution happens at render: event.zIndex verbatim, else 10 + column.
 */
function packTimedSegments<TData extends object>(segments: EventCalendarSegment<TData>[]): void {
  if (segments.length === 0) return;

  type Working = {
    seg: EventCalendarSegment<TData>;
    startMin: number;
    effEnd: number;
  };

  const items: Working[] = segments
    .map((seg) => {
      const { startMin, endMin } = segmentMinutes(seg);
      return {
        seg,
        startMin,
        effEnd: Math.max(endMin, startMin + MIN_PACK_SLOT),
      };
    })
    .toSorted(
      (a, b) =>
        a.startMin - b.startMin ||
        b.effEnd - b.startMin - (a.effEnd - a.startMin) ||
        a.seg.occurrence.key.localeCompare(b.seg.occurrence.key),
    );

  // Sweep into connected clusters
  const clusters: Working[][] = [];
  let current: Working[] = [];
  let clusterEnd = -Infinity;
  for (const item of items) {
    if (item.startMin >= clusterEnd) {
      current = [];
      clusters.push(current);
      clusterEnd = -Infinity;
    }
    current.push(item);
    clusterEnd = Math.max(clusterEnd, item.effEnd);
  }

  for (const cluster of clusters) {
    // Greedy column assignment
    const columns: { end: number; items: Working[] }[] = [];
    for (const item of cluster) {
      let column = columns.find((c) => c.end <= item.startMin);
      if (!column) {
        column = { end: 0, items: [] };
        columns.push(column);
      }
      column.end = item.effEnd;
      column.items.push(item);
      item.seg.column = columns.indexOf(column);
    }

    // Partial-overlap expansion: widen rightward into free columns
    columns.forEach((column, col) => {
      const rightward = columns.slice(col + 1);
      for (const item of column.items) {
        const blockedAt = rightward.findIndex((other) =>
          other.items.some((o) => o.startMin < item.effEnd && o.effEnd > item.startMin),
        );
        item.seg.columnCount = columns.length;
        item.seg.columnSpan = 1 + (blockedAt === -1 ? rightward.length : blockedAt);
      }
    });
  }
}

/**
 * Greedy lane packing for bar segments within one week row (7 columns).
 * Mutates lane/rowIndex/colStart/colSpan on the segments, in place.
 */
/**
 * Build the laned month-row bars for one week: consecutive-day segments of
 * the same occurrence merge into ONE bar (colStart -> colSpan) stacked into
 * lanes. Returns NEW segment objects - the shared per-day segments (also
 * rendered by the all-day rows and day cells) must stay pristine: mutating
 * their isEnd/continues flags gave the first-day chip a whole-bar shape and
 * a bogus end resize handle in the week all-day row, where dragging it
 * collapsed the event to a single day.
 */
function packWeekRowLanes<TData extends object>(
  segments: EventCalendarSegment<TData>[],
  rowIndex: number,
  rowStart: Date,
  timeZone: string,
): EventCalendarSegment<TData>[] {
  type Bar = {
    seg: EventCalendarSegment<TData>;
    colStart: number;
    colSpan: number;
    isStart: boolean;
    isEnd: boolean;
    lane: number;
  };

  const bars: Bar[] = segments.map((seg) => {
    const dayIndex = Math.round(
      (zonedStartOfDay(seg.day, timeZone).getTime() - zonedStartOfDay(rowStart, timeZone).getTime()) / (24 * 60 * 60 * 1000),
    );
    return {
      seg,
      colStart: Math.max(0, Math.min(6, dayIndex)),
      colSpan: 1,
      isStart: seg.isStart,
      isEnd: seg.isEnd,
      lane: 0,
    };
  });

  // Merge consecutive-day segments of the same occurrence into one bar per row
  const merged = new Map<string, Bar>();
  for (const bar of bars) {
    const key = bar.seg.occurrence.key;
    const existing = merged.get(key);
    if (existing) {
      const start = Math.min(existing.colStart, bar.colStart);
      const end = Math.max(existing.colStart + existing.colSpan, bar.colStart + bar.colSpan);
      existing.colStart = start;
      existing.colSpan = end - start;
      existing.isStart = existing.isStart || bar.isStart;
      existing.isEnd = existing.isEnd || bar.isEnd;
    } else {
      merged.set(key, bar);
    }
  }

  const rowBars = Array.from(merged.values()).toSorted(
    (a, b) => a.colStart - b.colStart || b.colSpan - a.colSpan || a.seg.occurrence.key.localeCompare(b.seg.occurrence.key),
  );

  // Bars arrive sorted by start column, so a lane is free for a bar exactly
  // when the lane's last bar ended at or before that column.
  const laneEnds: number[] = [];
  for (const bar of rowBars) {
    let lane = laneEnds.findIndex((end) => end <= bar.colStart);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = bar.colStart + bar.colSpan;
    bar.lane = lane;
  }

  return rowBars.map((bar) => ({
    ...bar.seg,
    isStart: bar.isStart,
    isEnd: bar.isEnd,
    continuesBefore: !bar.isStart,
    continuesAfter: !bar.isEnd,
    lane: bar.lane,
    rowIndex,
    colStart: bar.colStart,
    colSpan: bar.colSpan,
  }));
}

interface EventCalendarDayBucket<TData extends object = DataObject> {
  allDay: EventCalendarSegment<TData>[];
  timed: EventCalendarSegment<TData>[];
}

interface EventCalendarWeekRow<TData extends object = DataObject> {
  rowIndex: number;
  rowStart: Date;
  /** Laned bar segments (one per occurrence per row). */
  bars: EventCalendarSegment<TData>[];
}

interface EventCalendarIndex<TData extends object = DataObject> {
  occurrences: EventCalendarOccurrence<TData>[];
  byDay: Map<string, EventCalendarDayBucket<TData>>;
  weekRows: EventCalendarWeekRow<TData>[];
}

interface BuildIndexOptions<TData extends object> {
  timeZone: string;
  weekStartsOn: WeekStartsOn;
  eventOrder?: (a: EventCalendarOccurrence<TData>, b: EventCalendarOccurrence<TData>) => number;
  getOccurrences?: (
    event: CalendarEvent<TData>,
    range: EventCalendarDateRange,
    ctx: { timeZone: string },
  ) => Array<{ start: Date; end: Date }> | null;
}

function defaultEventOrder<TData extends object>(a: EventCalendarOccurrence<TData>, b: EventCalendarOccurrence<TData>): number {
  return (
    a.start.getTime() - b.start.getTime() ||
    b.end.getTime() - b.start.getTime() - (a.end.getTime() - a.start.getTime()) ||
    a.key.localeCompare(b.key)
  );
}

function buildEventIndex<TData extends object>(
  events: CalendarEvent<TData>[],
  visibleRange: EventCalendarDateRange,
  opts: BuildIndexOptions<TData>,
): EventCalendarIndex<TData> {
  const { timeZone, weekStartsOn } = opts;
  const order = opts.eventOrder ?? defaultEventOrder;

  // RECURRENCE-ID override replacement: an event carrying recurringEventId +
  // originalStart is an edited single occurrence of that series. The parent's
  // expansion drops the replaced instant; the override renders as its own
  // occurrence through the normal path below.
  const overrideTimes = new Map<string, Set<number>>();
  for (const event of events) {
    if (!event.recurringEventId || !event.originalStart) continue;
    let times = overrideTimes.get(event.recurringEventId);
    if (!times) overrideTimes.set(event.recurringEventId, (times = new Set()));
    times.add(event.originalStart.getTime());
  }

  const occurrences: EventCalendarOccurrence<TData>[] = [];
  for (const event of events) {
    const replaced = overrideTimes.get(event.id);
    const custom = opts.getOccurrences?.(event, visibleRange, { timeZone });
    if (custom) {
      custom.forEach((occ, i) => {
        if (replaced?.has(occ.start.getTime())) return;
        if (!rangesIntersect({ start: occ.start, end: occ.end }, visibleRange)) return;
        occurrences.push({
          key: `${event.id}::${occ.start.toISOString()}`,
          eventId: event.id,
          event,
          start: occ.start,
          end: occ.end,
          allDay: event.allDay ?? false,
          isRecurring: true,
          recurrenceIndex: i,
        });
      });
      continue;
    }
    const expanded = expandRecurrence(event, visibleRange, { timeZone });
    occurrences.push(...(replaced ? expanded.filter((occ) => !replaced.has(occ.start.getTime())) : expanded));
  }
  occurrences.sort(order);

  const byDay = new Map<string, EventCalendarDayBucket<TData>>();
  const barSegmentsByRow = new Map<number, EventCalendarSegment<TData>[]>();
  const firstRowStart = startOfWeek(toZoned(visibleRange.start, timeZone), {
    weekStartsOn,
  });

  for (const occurrence of occurrences) {
    const segments = segmentOccurrence(occurrence, visibleRange, timeZone);
    const bar = isBarOccurrence(occurrence, timeZone);
    for (const seg of segments) {
      const key = getDayKey(seg.day, timeZone);
      let bucket = byDay.get(key);
      if (!bucket) {
        bucket = { allDay: [], timed: [] };
        byDay.set(key, bucket);
      }
      if (bar) {
        bucket.allDay.push(seg);
        // calendar-day math, not a fixed 168h divisor: DST transition weeks
        // are 167/169h long and the fixed divisor mis-buckets every later
        // Sunday one row early (which then clamps into the wrong column)
        const rowIndex = Math.floor(differenceInCalendarDays(toZoned(seg.day, timeZone), firstRowStart) / 7);
        const rowBucket = barSegmentsByRow.get(rowIndex) ?? [];
        rowBucket.push(seg);
        barSegmentsByRow.set(rowIndex, rowBucket);
      } else {
        bucket.timed.push(seg);
      }
    }
  }

  for (const bucket of byDay.values()) {
    packTimedSegments(bucket.timed);
  }

  const weekRows: EventCalendarWeekRow<TData>[] = [];
  for (const [rowIndex, segs] of barSegmentsByRow) {
    const rowStart = addWeeks(firstRowStart, rowIndex);
    weekRows.push({
      rowIndex,
      rowStart,
      bars: packWeekRowLanes(segs, rowIndex, rowStart, timeZone),
    });
  }
  weekRows.sort((a, b) => a.rowIndex - b.rowIndex);

  return { occurrences, byDay, weekRows };
}

/** Cache key for index memoization; cheap string compare. */
function getRangeKey(range: EventCalendarDateRange): string {
  return `${range.start.getTime()}-${range.end.getTime()}`;
}

/** Depth-first flatten of the resource tree (parents included). */
function flattenResources(
  resources: EventCalendarResource[],
  depth = 0,
): Array<{ resource: EventCalendarResource; depth: number }> {
  const rows: Array<{ resource: EventCalendarResource; depth: number }> = [];
  for (const resource of resources) {
    rows.push({ resource, depth });
    if (resource.children?.length) {
      rows.push(...flattenResources(resource.children, depth + 1));
    }
  }
  return rows;
}

const DEFAULT_WEEKEND_DAYS = [0, 6];

/**
 * Resolves whether a day is an off day (non-working) in the display zone.
 * Callers pass the calendar's own weekendDays so the shading cannot contradict
 * the weekend the rest of the calendar renders; an explicit offDays.weekendDays
 * still wins over it.
 */
function resolveOffDay(
  day: Date,
  timeZone: string,
  config: boolean | EventCalendarOffDaysConfig | undefined,
  defaultWeekendDays?: number[],
): boolean {
  if (!config) return false;
  const resolved: EventCalendarOffDaysConfig = config === true ? {} : config;
  const weekendDays = resolved.weekendDays ?? defaultWeekendDays ?? DEFAULT_WEEKEND_DAYS;
  const zoned = toZoned(day, timeZone);
  if (weekendDays.includes(zoned.getDay())) return true;
  if (resolved.dates?.length) {
    const key = getDayKey(day, timeZone);
    if (resolved.dates.some((date) => getDayKey(date, timeZone) === key)) {
      return true;
    }
  }
  return resolved.isOffDay?.(day) ?? false;
}

/** The element if it is an HTML one, so its DOM members are known to exist. */
function asHtmlElement(element: Element | null | undefined): HTMLElement | null {
  return element instanceof HTMLElement ? element : null;
}

/** The HTML elements under `root` that match `selector`, in document order. */
function queryHtmlElements(root: Element, selector: string): HTMLElement[] {
  return Array.from(root.querySelectorAll(selector)).filter((element) => element instanceof HTMLElement);
}

export {
  asHtmlElement,
  queryHtmlElements,
  buildEventIndex,
  dateAtClockMinutes,
  defaultEventOrder,
  eventsOverlap,
  flattenResources,
  getClockMinutes,
  getClockSlot,
  getClockWindow,
  getDayKey,
  getDayTotalMinutes,
  getRangeKey,
  getViewDateRange,
  isBarOccurrence,
  MIN_PACK_SLOT,
  packTimedSegments,
  packWeekRowLanes,
  rangesIntersect,
  resolveOffDay,
  segmentColumns,
  segmentMinutes,
  segmentOccurrence,
  snapMinutes,
  spansMultipleDays,
  stepDate,
  toZoned,
  zonedNextDay,
  zonedStartOfDay,
};
export type {
  BuildIndexOptions,
  EventCalendarDayBucket,
  EventCalendarIndex,
  EventCalendarWeekRow,
  ViewDateRanges,
  ViewRangeOptions,
  WeekStartsOn,
};
