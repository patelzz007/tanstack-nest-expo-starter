import {
  buildDependencyPath,
  buildEventIndex,
  defaultEventOrder,
  eventsOverlap,
  findResource,
  getBaselineVariance,
  getGanttDateRange,
  getLaneKey,
  occurrenceIntersects,
  packTimedSegments,
  reorderResources,
  resolveEventBaseline,
  resolveOffDay,
  spansMultipleDays,
  stepGanttDate,
  type GanttLaneMemo,
} from '@repo/ui/components/gantt/gantt-lib';
import type {
  GanttEvent,
  GanttResource,
  GanttScale,
  GanttSegment,
} from '@repo/ui/components/gantt/gantt-types';

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-18T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (iso: string): Date => new Date(`${iso}Z`);
const day = (iso: string): Date => at(`${iso}T00:00:00`);
const zone = { timeZone: 'UTC' };
const march = { start: day('2026-03-01'), end: day('2026-04-01') };
const event = (overrides: Partial<GanttEvent> = {}): GanttEvent => ({
  id: 'e',
  title: 'Sync',
  start: at('2026-03-02T09:00:00'),
  end: at('2026-03-02T10:00:00'),
  ...overrides,
});

/** A row segment occupying minutes `from` to `to`; omit them to leave them unset. */
const segment = (id: string, from?: number, to?: number): GanttSegment => {
  const start = at('2026-03-02T00:00:00');
  return {
    occurrence: {
      key: id,
      eventId: id,
      event: event({ id }),
      start,
      end: at('2026-03-02T01:00:00'),
      allDay: false,
      isRecurring: false,
    },
    day: start,
    isStart: true,
    isEnd: true,
    continuesBefore: false,
    continuesAfter: false,
    startMin: from,
    endMin: to,
  };
};

/** The remembered lane of an unmoved segment. */
const memo = (item: GanttSegment, lane: number): [string, GanttLaneMemo] => [
  getLaneKey(item.occurrence),
  { lane, startMs: item.occurrence.start.getTime(), endMs: item.occurrence.end.getTime() },
];

const columns = (items: GanttSegment[]): (number | undefined)[] => items.map((item) => item.column);

describe('gantt ranges', () => {
  it.each<[GanttScale, string, string]>([
    ['day', '2026-03-18', '2026-03-19'],
    ['week', '2026-03-16', '2026-03-23'],
    ['year', '2026-01-01', '2027-01-01'],
  ])('covers a %s', (scale, start, end) => {
    const range = getGanttDateRange(scale, at('2026-03-18T12:00:00'), {
      ...zone,
      weekStartsOn: 1,
    }).visibleRange;

    expect([range.start.getTime(), range.end.getTime()]).toEqual([
      day(start).getTime(),
      day(end).getTime(),
    ]);
  });

  it('adds no week to a quarter that ends on a week boundary', () => {
    const { visibleRange } = getGanttDateRange('quarter', day('2028-09-01'), {
      ...zone,
      weekStartsOn: 0,
    });

    expect(visibleRange.end.getTime()).toBe(day('2028-10-01').getTime());
  });

  it.each<[GanttScale, string]>([
    ['day', '2026-03-17'],
    ['week', '2026-03-11'],
    ['month', '2026-02-18'],
    ['year', '2025-03-18'],
  ])('steps a %s back', (scale, expected) => {
    expect(stepGanttDate(scale, day('2026-03-18'), -1, zone).getTime()).toBe(
      day(expected).getTime(),
    );
  });
});

describe('gantt overlap rules', () => {
  it('treats ranges as half open, except a milestone on the start', () => {
    const touching = { start: march.end, end: day('2026-04-02') };

    expect(eventsOverlap(march, touching)).toBe(false);
    expect(eventsOverlap(march, march)).toBe(true);
    expect(occurrenceIntersects({ start: march.start, end: march.start }, march)).toBe(true);
    expect(occurrenceIntersects({ start: march.end, end: march.end }, march)).toBe(false);
    expect(occurrenceIntersects({ start: day('2026-01-01'), end: day('2026-01-01') }, march)).toBe(
      false,
    );
  });

  it('counts exactly one day as a single day', () => {
    expect(spansMultipleDays({ start: day('2026-03-01'), end: day('2026-03-02') })).toBe(false);
    expect(spansMultipleDays({ start: day('2026-03-01'), end: day('2026-03-03') })).toBe(true);
  });
});

describe('gantt baselines', () => {
  const planned = { baselineStart: day('2026-03-02'), baselineEnd: day('2026-03-03') };

  it('needs both ends, in order, on a one-off event', () => {
    expect(resolveEventBaseline({ baselineStart: day('2026-03-02') })).toBeNull();
    expect(resolveEventBaseline({ baselineEnd: day('2026-03-02') })).toBeNull();
    expect(resolveEventBaseline({ ...planned, recurrence: 'FREQ=DAILY' })).toBeNull();
    expect(
      resolveEventBaseline({ baselineStart: planned.baselineEnd, baselineEnd: day('2026-03-01') }),
    ).toBeNull();
    expect(
      resolveEventBaseline({
        baselineStart: day('2026-03-02'),
        baselineEnd: day('2026-03-02'),
      })?.milestone,
    ).toBe(true);
  });

  it('reports an early finish', () => {
    expect(getBaselineVariance(event(planned))).toBe('early');
  });
});

describe('dependency paths', () => {
  const opts = { clearance: 10, laneStep: 12, arrowSize: 8 };

  it('loops toward the target when a source has no room ahead', () => {
    const below = buildDependencyPath({ x: 100, y: 10 }, { x: 50, y: 50 }, opts);
    const above = buildDependencyPath({ x: 100, y: 50 }, { x: 50, y: 10 }, opts);

    expect(below.line).toBe('M 100 10 H 110 V 22 H 40 V 50 H 42');
    expect(above.line).toBe('M 100 50 H 110 V 38 H 40 V 10 H 42');
  });

  it('shares one trunk between several sources', () => {
    const { line } = buildDependencyPath(
      [
        { x: 0, y: 0 },
        { x: 95, y: 20 },
      ],
      { x: 100, y: 40 },
      { ...opts, minStub: 5 },
    );

    expect(line).toBe('M 0 0 H 90 V 40 H 92 M 95 20 H 105 V 32 H 90 V 40 H 92');
  });
});

describe('packTimedSegments', () => {
  it('leaves an empty row alone', () => {
    const none: GanttSegment[] = [];
    packTimedSegments(none);

    expect(none).toEqual([]);
  });

  it('reuses a lane across clusters and reserves a footprint for unsized segments', () => {
    const items = [segment('a'), segment('b', 10), segment('c', 100, 160)];
    packTimedSegments(items);

    expect(columns(items)).toEqual([0, 1, 0]);
    expect(items.map((item) => item.columnCount)).toEqual([2, 2, 2]);
  });

  it('orders equal starts by length and then key', () => {
    const items = [segment('c', 0, 60), segment('a', 0, 60), segment('b', 0, 90)];
    packTimedSegments(items);

    expect(columns(items)).toEqual([2, 1, 0]);
  });

  it('keeps unmoved schedules in their lanes and re-seats the moved one', () => {
    const a = segment('a', 0, 60);
    const b = segment('b', 0, 60);
    const moved = segment('c', 0, 60);
    packTimedSegments([a, b, moved], {
      preferredLanes: new Map([
        memo(a, 1),
        memo(b, 0),
        [getLaneKey(moved.occurrence), { lane: 0, startMs: 0, endMs: 0 }],
      ]),
    });

    expect(columns([a, b, moved])).toEqual([1, 0, 2]);
  });

  it('ignores a negative or already taken remembered lane', () => {
    const a = segment('a', 0, 60);
    const b = segment('b', 0, 60);
    const c = segment('c', 0, 60);
    packTimedSegments([a, b, c], {
      preferredLanes: new Map([memo(a, -1), memo(b, 1), memo(c, 1)]),
    });

    expect(columns([a, b, c])).toEqual([0, 1, 2]);
  });

  it('settles a schedule out from under an empty lane', () => {
    const a = segment('a', 0, 60);
    const b = segment('b', 200, 260);
    packTimedSegments([a, b], { preferredLanes: new Map([memo(a, 3), memo(b, 0)]) });

    expect(columns([a, b])).toEqual([0, 0]);
    expect(a.columnCount).toBe(1);
  });

  it('widens a schedule into the free lanes to its right', () => {
    const items = [
      segment('a', 0, 100),
      segment('b', 0, 40),
      segment('c', 0, 40),
      segment('d', 50, 90),
    ];
    packTimedSegments(items);

    expect(items.map((item) => item.columnSpan)).toEqual([1, 1, 1, 2]);
  });
});

describe('buildEventIndex', () => {
  const span = (from: string, to: string): { start: Date; end: Date } => ({
    start: day(from),
    end: day(to),
  });

  it('filters custom occurrences by range and by overrides', () => {
    const series = event({ allDay: true });
    const overrides = ['2026-03-03', '2026-03-04'].map((iso, index) =>
      event({ id: `o${index}`, recurringEventId: 'e', originalStart: day(iso) }),
    );
    const { occurrences } = buildEventIndex([series, ...overrides], march, {
      ...zone,
      getOccurrences: (subject) =>
        subject.id === 'e'
          ? [
              span('2026-03-03', '2026-03-04'),
              span('2026-05-01', '2026-05-02'),
              span('2026-03-05', '2026-03-06'),
            ]
          : null,
    });

    expect(occurrences.filter((item) => item.eventId === 'e')).toMatchObject([
      { start: day('2026-03-05'), allDay: true, isRecurring: true, recurrenceIndex: 2 },
    ]);
    expect(occurrences).toHaveLength(3);
  });

  it('accepts a custom order, and defaults custom rows to timed', () => {
    const { occurrences } = buildEventIndex([event({ id: 'a' }), event({ id: 'b' })], march, {
      ...zone,
      eventOrder: (a, b) => b.key.localeCompare(a.key),
      getOccurrences: (subject) => (subject.id === 'a' ? [march] : undefined),
    });

    expect(occurrences.map((item) => [item.eventId, item.allDay])).toEqual([
      ['b', false],
      ['a', false],
    ]);
  });

  it('orders by start, then longest first, then key', () => {
    const occurrence = (key: string, from: string, to: string) => ({
      ...segment(key).occurrence,
      ...span(from, to),
    });
    const sorted = [
      occurrence('d', '2026-03-03', '2026-03-04'),
      occurrence('c', '2026-03-02', '2026-03-03'),
      occurrence('b', '2026-03-02', '2026-03-03'),
      occurrence('a', '2026-03-02', '2026-03-05'),
    ].toSorted(defaultEventOrder);

    expect(sorted.map((item) => item.key)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('gantt tree moves and off days', () => {
  const tree: GanttResource[] = [
    {
      id: 'p',
      title: 'P',
      children: [
        { id: 'q', title: 'Q', children: [{ id: 'r', title: 'R' }] },
        { id: 's', title: 'S' },
      ],
    },
    { id: 't', title: 'T' },
  ];
  const childIds = (nodes: GanttResource[] | null, id: string): string[] | undefined =>
    findResource(nodes ?? [], id)?.children?.map((child) => child.id);

  it('moves a node into a nested parent or to the root, clamping the index', () => {
    expect(childIds(reorderResources(tree, 't', 'q', 99), 'q')).toEqual(['r', 't']);
    expect(childIds(reorderResources(tree, 't', 's', -5), 's')).toEqual(['t']);
    expect(reorderResources(tree, 'r', null, 1)?.map((node) => node.id)).toEqual(['p', 'r', 't']);
    expect(reorderResources(tree, 'p', 'p', 0)).toBeNull();
  });

  it('honours custom weekend days and a predicate', () => {
    const monday = at('2026-03-09T12:00:00');

    expect(resolveOffDay(monday, 'UTC', { weekendDays: [1] })).toBe(true);
    expect(resolveOffDay(monday, 'UTC', { dates: [day('2026-03-10')] })).toBe(false);
    expect(resolveOffDay(monday, 'UTC', { isOffDay: () => true })).toBe(true);
  });
});
