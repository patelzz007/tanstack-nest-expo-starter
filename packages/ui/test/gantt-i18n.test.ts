import { TZDate } from '@date-fns/tz';
import { DEFAULT_GANTT_I18N, mergeGanttI18n } from '@repo/ui/components/gantt/gantt-i18n';
import type { GanttScale } from '@repo/ui/components/gantt/gantt-types';

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-18T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (iso: string): TZDate => new TZDate(`${iso}Z`, 'UTC');
const { functions, labels } = DEFAULT_GANTT_I18N;

/** The title of a period running from `start` to the exclusive `end`. */
const title = (scale: GanttScale, start: string, end: string): string => {
  const range = { start: at(start), end: at(end) };
  return functions.formatTitle(scale, {
    date: range.start,
    activeRange: range,
    visibleRange: range,
  });
};

const time = (start: string, end: string, allDay = false): string =>
  functions.formatEventTime(at(start), at(end), allDay);

describe('default gantt labels', () => {
  it('words counts and values', () => {
    expect([labels.events(1), labels.events(3)]).toEqual(['1 event', '3 events']);
    expect([labels.durationDays(1), labels.durationDays(2)]).toEqual(['1 day', '2 days']);
    expect(labels.week(7)).toBe('W7');
    expect(labels.jumpToBar('Brief')).toBe('Scroll to "Brief"');
    expect(labels.progress(40)).toBe('40% complete');
    expect(labels.planned('Mar 1')).toBe('Planned Mar 1');
  });
});

describe('formatTitle', () => {
  it.each<[GanttScale, string]>([
    ['day', 'Monday, March 2, 2026'],
    ['month', 'March 2026'],
    ['quarter', 'Q1 2026'],
    ['year', '2026'],
  ])('names a %s', (scale, expected) => {
    expect(title(scale, '2026-03-02T00:00:00', '2026-03-03T00:00:00')).toBe(expected);
  });

  it.each([
    ['2026-03-02', '2026-03-09', 'March 2 - 8, 2026'],
    ['2026-03-30', '2026-04-06', 'Mar 30 - Apr 5, 2026'],
    ['2025-12-29', '2026-01-05', 'Dec 29, 2025 - Jan 4, 2026'],
  ])('labels the week from %s', (start, end, expected) => {
    expect(title('week', `${start}T00:00:00`, `${end}T00:00:00`)).toBe(expected);
  });
});

describe('formatEventTime', () => {
  it('shows a milestone as one instant', () => {
    expect(time('2026-03-02T09:00:00', '2026-03-02T09:00:00')).toBe('Mar 2, 9:00 AM');
    expect(time('2026-03-02T00:00:00', '2026-03-02T00:00:00', true)).toBe('Mar 2, 2026');
  });

  it.each([
    ['2026-03-02', '2026-03-03', 'Mar 2, 2026'],
    ['2026-03-02', '2026-03-05', 'Mar 2 - Mar 4, 2026'],
    ['2025-12-30', '2026-01-03', 'Dec 30, 2025 - Jan 2, 2026'],
    // a reversed range is invalid input; the start alone is shown
    ['2026-03-05', '2026-03-02', 'Mar 5, 2026'],
  ])('shows all day %s to %s as dates', (start, end, expected) => {
    expect(time(`${start}T00:00:00`, `${end}T00:00:00`, true)).toBe(expected);
  });

  it('adds dates only when a timed event crosses a day', () => {
    expect(time('2026-03-02T09:00:00', '2026-03-02T10:30:00')).toBe('9:00 AM - 10:30 AM');
    expect(time('2026-03-02T14:00:00', '2026-03-03T00:00:00')).toBe('2:00 PM - 12:00 AM');
    expect(time('2026-03-02T09:00:00', '2026-03-03T09:00:00')).toBe(
      'Mar 2, 9:00 AM - Mar 3, 9:00 AM',
    );
    expect(time('2026-03-02T10:00:00', '2026-03-02T09:00:00')).toBe('10:00 AM - 9:00 AM');
  });
});

describe('range and aria labels', () => {
  it('ends a day range on the last day inside it', () => {
    expect(
      functions.formatDayRange({
        start: at('2026-03-02T00:00:00'),
        end: at('2026-03-05T00:00:00'),
      }),
    ).toBe('Mar 2 - Mar 4');
  });

  it('joins only the parts that are present', () => {
    expect(
      functions.formatEventAriaLabel({ title: 'Brief', timeLabel: 'Mar 2', continues: false }),
    ).toBe('Brief, Mar 2');
    expect(
      functions.formatEventAriaLabel({
        title: 'Brief',
        timeLabel: 'Mar 2',
        milestoneLabel: 'milestone',
        rowTitle: 'Planning',
        progressLabel: '40% complete',
        plannedLabel: 'Planned Mar 1',
        continues: true,
      }),
    ).toBe('Brief, Mar 2, milestone, Planning, 40% complete, Planned Mar 1, continues');
  });
});

describe('mergeGanttI18n', () => {
  it('returns the defaults without overrides', () => {
    expect(mergeGanttI18n()).toBe(DEFAULT_GANTT_I18N);
  });

  it('replaces single keys and feeds them to the default renderers', () => {
    const merged = mergeGanttI18n({
      labels: { continues: 'weiter', scales: { day: 'Tag' } },
      formats: { eventTime: 'HH:mm' },
      functions: { formatDayRange: () => 'range' },
    });

    expect(merged.labels.scales).toMatchObject({ day: 'Tag', week: 'Week' });
    expect(merged.labels.today).toBe('Today');
    expect(
      merged.functions.formatEventTime(at('2026-03-02T13:00:00'), at('2026-03-02T14:00:00'), false),
    ).toBe('13:00 - 14:00');
    expect(
      merged.functions.formatEventAriaLabel({ title: 'a', timeLabel: 'b', continues: true }),
    ).toBe('a, b, weiter');
    expect(
      merged.functions.formatDayRange({
        start: at('2026-03-02T00:00:00'),
        end: at('2026-03-05T00:00:00'),
      }),
    ).toBe('range');
  });

  it('accepts overrides that leave labels alone', () => {
    expect(mergeGanttI18n({}).labels).toEqual(labels);
  });
});
