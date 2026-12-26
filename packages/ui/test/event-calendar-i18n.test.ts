import {
  DEFAULT_EVENT_CALENDAR_I18N,
  mergeEventCalendarI18n,
} from '@repo/ui/components/event-calendar/event-calendar-i18n';
import type { CalendarView } from '@repo/ui/components/event-calendar/event-calendar-types';

// The default formatters read local time, so these dates are built in local time too.
const local = (month: number, day: number, hour = 0, year = 2026): Date =>
  new Date(year, month - 1, day, hour);

const title = (
  view: CalendarView,
  start: Date,
  end: Date,
  i18n = DEFAULT_EVENT_CALENDAR_I18N,
): string => {
  const range = { start, end };
  return i18n.functions.formatTitle(view, {
    date: local(3, 18),
    activeRange: range,
    visibleRange: range,
  });
};

describe('default event calendar i18n', () => {
  it('words the counted and templated labels', () => {
    const { labels, viewNames } = DEFAULT_EVENT_CALENDAR_I18N;

    expect([labels.more(2), labels.moreCompact(2), labels.week(12)]).toEqual([
      '+2 more',
      '+2',
      'W12',
    ]);
    expect([labels.events(1), labels.events(2)]).toEqual(['1 event', '2 events']);
    expect([labels.toggleDayEvents(1, true), labels.toggleDayEvents(3, false)]).toEqual([
      '1 event',
      '3 events',
    ]);
    expect([labels.timeFrom('9'), labels.timeUntil('5'), labels.timeRange('9', '5')]).toEqual([
      'From 9',
      'Until 5',
      '9 - 5',
    ]);
    expect(labels.eventDetails('Sync')).toBe('Sync');
    expect([viewNames.days(1), viewNames.days(5)]).toEqual(['1 day', '5 days']);
  });

  it('titles the month, day and resource views from the anchor date', () => {
    const start = local(3, 1);
    const end = local(4, 1);

    expect(title('month', start, end)).toBe('March 2026');
    expect(title('day', start, end)).toBe('Wednesday, March 18, 2026');
    expect(title('resource', start, end)).toBe('Wednesday, March 18, 2026');
  });

  it('titles a range by how much of it the two ends share', () => {
    expect(title('week', local(3, 15), local(3, 22))).toBe('March 15 - 21, 2026');
    expect(title('days', local(3, 29), local(4, 3))).toBe('Mar 29 - Apr 2, 2026');
    expect(title('agenda', local(12, 30), local(1, 3, 0, 2027))).toBe('Dec 30, 2026 - Jan 2, 2027');
  });

  it('words event times, naming the dates only when the event crosses a day', () => {
    const { formatEventTime, formatDayRange } = DEFAULT_EVENT_CALENDAR_I18N.functions;

    expect(formatEventTime(local(3, 1), local(3, 2), true)).toBe('All day');
    expect(formatEventTime(local(3, 1, 14), local(3, 2), false)).toBe('2:00 PM - 12:00 AM');
    expect(formatEventTime(local(3, 1, 9), local(3, 2, 9), false)).toBe(
      'Mar 1, 9:00 AM - Mar 2, 9:00 AM',
    );
    expect(formatEventTime(local(3, 1, 9), local(3, 1, 9), false)).toBe('9:00 AM - 9:00 AM');
    expect(formatDayRange({ start: local(3, 1), end: local(3, 4) })).toBe('Mar 1 - Mar 3');
  });
});

describe('mergeEventCalendarI18n', () => {
  it('returns the defaults themselves when there is nothing to override', () => {
    expect(mergeEventCalendarI18n()).toBe(DEFAULT_EVENT_CALENDAR_I18N);
  });

  it('replaces single keys and feeds overridden formats to the default functions', () => {
    const merged = mergeEventCalendarI18n({
      labels: { today: 'Heute' },
      viewNames: { month: 'Monat' },
      formats: { weekTitle: "'W' w", agendaTitle: 'yyyy', resourceTitle: 'MMMM' },
    });

    expect(merged.labels.today).toBe('Heute');
    expect(merged.labels.next).toBe('Next');
    expect(merged.viewNames.month).toBe('Monat');
    expect(title('week', local(3, 15), local(3, 22), merged)).toBe('W 12');
    expect(title('agenda', local(3, 15), local(3, 22), merged)).toBe('2026');
    expect(title('resource', local(3, 15), local(3, 22), merged)).toBe('March');
  });

  it('lets an explicit function override win', () => {
    const merged = mergeEventCalendarI18n({ functions: { formatDayRange: () => 'custom' } });

    expect(merged.functions.formatDayRange({ start: local(3, 1), end: local(3, 2) })).toBe(
      'custom',
    );
  });
});
