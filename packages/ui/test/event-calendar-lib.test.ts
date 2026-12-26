import {
  buildEventIndex,
  getDayKey,
  getViewDateRange,
  isBarOccurrence,
  resolveOffDay,
  stepDate,
  type WeekStartsOn,
} from '@repo/ui/components/event-calendar/event-calendar-lib';
import {
  EventCalendarRecurrenceError,
  expandRecurrence,
  formatRRuleString,
  parseRRuleString,
} from '@repo/ui/components/event-calendar/event-calendar-recurrence';
import type { CalendarEvent } from '@repo/ui/components/event-calendar/event-calendar-types';

const at = (iso: string) => new Date(`${iso}Z`);
const zone = { timeZone: 'UTC' };
const range = { start: at('2026-03-01T00:00:00'), end: at('2026-04-12T00:00:00') };
const weekStartsOn: WeekStartsOn = 0;
const view = {
  timeZone: 'UTC',
  weekStartsOn,
  dayCount: 3,
  agendaDayCount: 14,
  fixedWeeks: false,
};
const event = (overrides: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e',
  title: 'Sync',
  start: at('2026-03-02T09:00:00'),
  end: at('2026-03-02T10:00:00'),
  ...overrides,
});
const days = (rule: string, start = '2026-03-02') =>
  expandRecurrence(
    event({ recurrence: rule, start: at(`${start}T09:00:00`), end: at(`${start}T10:00:00`) }),
    range,
    zone,
  ).map((item) => item.start.toISOString().slice(0, 10));

describe('event calendar date helpers', () => {
  it('computes the visible range of each view', () => {
    const date = at('2026-03-18T12:00:00');
    const iso = (value: Date) => new Date(value.getTime()).toISOString().slice(0, 10);
    const bounds = (name: 'month' | 'week' | 'day' | 'days' | 'agenda') => {
      const { visibleRange } = getViewDateRange(name, date, view);
      return [iso(visibleRange.start), iso(visibleRange.end)];
    };

    expect(bounds('month')).toEqual(['2026-03-01', '2026-04-05']);
    expect(bounds('week')).toEqual(['2026-03-15', '2026-03-22']);
    expect(bounds('day')).toEqual(['2026-03-18', '2026-03-19']);
    expect(bounds('days')).toEqual(['2026-03-18', '2026-03-21']);
    expect(bounds('agenda')).toEqual(['2026-03-18', '2026-04-01']);
  });

  it('keeps a month end a month end when stepping', () => {
    const opts = { ...zone, dayCount: 3, agendaDayCount: 7 };
    const february = stepDate('month', at('2026-01-31T12:00:00'), 1, opts);

    expect(getDayKey(february, 'UTC')).toBe('2026-02-28');
    expect(getDayKey(stepDate('month', february, -1, opts), 'UTC')).toBe('2026-01-31');
    expect(getDayKey(stepDate('days', february, 1, opts), 'UTC')).toBe('2026-03-03');
  });

  it('tells bar events from timed ones and marks off days', () => {
    const oneDay = { start: at('2026-03-02T00:00:00'), end: at('2026-03-03T00:00:00') };

    expect(
      isBarOccurrence({
        key: 'k',
        eventId: 'e',
        event: event(),
        allDay: false,
        isRecurring: false,
        ...oneDay,
      }),
    ).toBe(false);
    expect(resolveOffDay(at('2026-03-06T12:00:00'), 'UTC', true, [5])).toBe(true);
    expect(resolveOffDay(at('2026-03-06T12:00:00'), 'UTC', false)).toBe(false);
  });

  it('buckets events by day, packs overlaps and lays out multi-day bars', () => {
    const index = buildEventIndex(
      [
        event({ id: 'a' }),
        event({ id: 'b', start: at('2026-03-02T09:30:00'), end: at('2026-03-02T11:00:00') }),
        event({
          id: 'trip',
          start: at('2026-03-06T00:00:00'),
          end: at('2026-03-10T00:00:00'),
          allDay: true,
        }),
      ],
      range,
      { ...zone, weekStartsOn: 0 },
    );

    expect(
      index.byDay.get('2026-03-02')?.timed.map((segment) => [segment.column, segment.columnCount]),
    ).toEqual([
      [0, 2],
      [1, 2],
    ]);
    expect(index.byDay.get('2026-03-07')?.allDay).toHaveLength(1);
    expect(index.weekRows.map((row) => row.bars.at(0))).toEqual([
      expect.objectContaining({ colStart: 5, colSpan: 2, continuesAfter: true }),
      expect.objectContaining({ colStart: 0, colSpan: 2, continuesBefore: true }),
    ]);
  });
});

describe('event calendar recurrence', () => {
  it('round-trips an RRULE string with ordinals', () => {
    const rule = 'FREQ=MONTHLY;COUNT=3;BYDAY=-1FR';

    expect(formatRRuleString(parseRRuleString(rule))).toBe(rule);
  });

  it('expands weekly, last-weekday and month-day rules', () => {
    expect(days('FREQ=WEEKLY;BYDAY=MO,WE;COUNT=3')).toEqual([
      '2026-03-02',
      '2026-03-04',
      '2026-03-09',
    ]);
    expect(days('FREQ=MONTHLY;BYDAY=-1FR')).toEqual(['2026-03-27']);
    expect(days('FREQ=MONTHLY;BYMONTHDAY=-1', '2026-01-31')).toEqual(['2026-03-31']);
  });

  it('clamps a monthly anchor on the 31st without drifting', () => {
    expect(days('FREQ=MONTHLY', '2026-01-31')).toEqual(['2026-03-31']);
  });

  it('numbers a fast-forwarded series from its anchor', () => {
    const [first] = expandRecurrence(
      event({
        recurrence: 'FREQ=DAILY',
        start: at('2026-01-01T09:00:00'),
        end: at('2026-01-01T10:00:00'),
      }),
      range,
      zone,
    );

    expect(first?.recurrenceIndex).toBe(59);
  });

  it('keeps wall-clock time across a daylight saving change', () => {
    const occurrences = expandRecurrence(
      event({
        recurrence: 'FREQ=DAILY;COUNT=2',
        start: at('2026-03-07T14:00:00'),
        end: at('2026-03-07T15:00:00'),
      }),
      range,
      { timeZone: 'America/New_York' },
    );

    expect(occurrences.map((item) => item.start.getUTCHours())).toEqual([14, 13]);
  });

  it('rejects unsupported parts', () => {
    expect(() => parseRRuleString('FREQ=DAILY;BYSETPOS=1')).toThrow(EventCalendarRecurrenceError);
    expect(() => parseRRuleString('FREQ=DAILY;UNTIL=soon')).toThrow('UNTIL=soon');
  });
});
