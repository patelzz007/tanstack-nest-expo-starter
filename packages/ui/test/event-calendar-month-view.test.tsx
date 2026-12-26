import {
  EventCalendar,
  useEventCalendar,
  type EventCalendarInstance,
  type EventCalendarProps,
} from '@repo/ui/components/event-calendar/event-calendar';
import type * as CalendarModule from '@repo/ui/components/event-calendar/event-calendar';
import type * as DndModule from '@repo/ui/components/event-calendar/event-calendar-dnd';
import { EventCalendarMonthView } from '@repo/ui/components/event-calendar/event-calendar-month-view';
import type {
  CalendarEvent,
  EventCalendarDragState,
  EventCalendarSegment,
  EventCalendarSlotDraft,
} from '@repo/ui/components/event-calendar/event-calendar-types';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

const hooks = vi.hoisted(
  (): {
    stripLayout: boolean;
    beginCreate: (day: Date, allDay: boolean) => void;
  } => ({ stripLayout: false, beginCreate: () => {} }),
);

// Optional layout fields are what the index fills in; dropping them shows the view's fallbacks.
vi.mock('@repo/ui/components/event-calendar/event-calendar', async (importOriginal) => {
  const actual = await importOriginal<typeof CalendarModule>();
  const bare = ({
    occurrence,
    day,
    isStart,
    isEnd,
    continuesBefore,
    continuesAfter,
  }: EventCalendarSegment<object>): EventCalendarSegment<object> => ({
    occurrence,
    day,
    isStart,
    isEnd,
    continuesBefore,
    continuesAfter,
  });
  return {
    ...actual,
    useEventCalendarWeek: (day: Date) => {
      const week = actual.useEventCalendarWeek(day);
      return hooks.stripLayout ? { ...week, rowStart: null, bars: week.bars.map(bare) } : week;
    },
    useEventCalendarDay: (day: Date) => {
      const result = actual.useEventCalendarDay(day);
      if (!hooks.stripLayout) return result;
      const { allDay, timed } = result.segments;
      return { ...result, segments: { allDay, timed: timed.map(bare) } };
    },
  };
});

vi.mock('@repo/ui/components/event-calendar/event-calendar-dnd', async (importOriginal) => {
  const actual = await importOriginal<typeof DndModule>();
  return {
    ...actual,
    useEventCalendarGestures: () => {
      const gestures = actual.useEventCalendarGestures();
      return {
        ...gestures,
        beginCreate: (e: React.PointerEvent, day: Date, allDay: boolean): void => {
          hooks.beginCreate(day, allDay);
          gestures.beginCreate(e, day, allDay);
        },
      };
    },
  };
});

const at = (iso: string): Date => new Date(`${iso}Z`);

const timed = (id: string, day: string, from: string, to: string): CalendarEvent => ({
  id,
  title: id,
  start: at(`${day}T${from}:00`),
  end: at(`${day}T${to}:00`),
});

const bar = (id: string, from: string, to: string): CalendarEvent => ({
  id,
  title: id,
  start: at(`${from}T00:00:00`),
  end: at(`${to}T00:00:00`),
  allDay: true,
});

function Probe({
  onInstance,
}: {
  onInstance: (instance: EventCalendarInstance<object>) => void;
}): null {
  onInstance(useEventCalendar());
  return null;
}

function setup(props: EventCalendarProps = {}, view = <EventCalendarMonthView />) {
  const captured: EventCalendarInstance<object>[] = [];
  const result = render(
    <EventCalendar timeZone="UTC" defaultDate={at('2026-03-18T12:00:00')} {...props}>
      <Probe onInstance={(instance) => captured.push(instance)} />
      {view}
    </EventCalendar>,
  );
  const instance = captured.at(-1);
  if (!instance) throw new Error('no calendar instance');
  return { ...result, instance };
}

function element(selector: string, root: ParentNode = document): HTMLElement {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLElement)) throw new Error(`nothing matches ${selector}`);
  return found;
}

const all = (slot: string, root: ParentNode = document): Element[] => [
  ...root.querySelectorAll(`[data-slot=${slot}]`),
];

const cell = (day: string): HTMLElement =>
  element(
    `[data-slot=event-calendar-month-cell][data-ec-day="${at(`${day}T00:00:00`).getTime()}"]`,
  );

const chipTitles = (root: ParentNode): (string | null)[] =>
  all('event-calendar-event', root).map((chip) => chip.getAttribute('aria-label'));

function dragOf(
  instance: EventCalendarInstance<object>,
  eventId: string,
  patch: Partial<EventCalendarDragState> = {},
): EventCalendarDragState<object> {
  const occurrence = instance.api.getOccurrences().find((item) => item.eventId === eventId);
  if (!occurrence) throw new Error(`no occurrence of ${eventId}`);
  return {
    kind: 'move',
    occurrence,
    proposedStart: occurrence.start,
    proposedEnd: occurrence.end,
    proposedAllDay: occurrence.allDay,
    proposedDayGranular: true,
    valid: true,
    ...patch,
  };
}

const moveTo = (
  instance: EventCalendarInstance<object>,
  id: string,
  day: string,
  from: string,
  to: string,
  patch: Partial<EventCalendarDragState> = {},
): void => {
  act(() =>
    instance.internals.setDrag(
      dragOf(instance, id, {
        proposedStart: at(`${day}T${from}:00`),
        proposedEnd: at(`${day}T${to}:00`),
        ...patch,
      }),
    ),
  );
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at('2026-03-18T12:00:00'));
  hooks.stripLayout = false;
  hooks.beginCreate = () => {};
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('EventCalendarMonthView grid', () => {
  it('labels the grid, marks today and outside days, and drops the last column border', () => {
    setup({ dayClassName: () => 'custom-day', todayClassName: 'custom-today' });

    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeInTheDocument();
    expect(cell('2026-03-18')).toHaveAttribute('data-today', 'true');
    expect(cell('2026-03-18')).toHaveClass('custom-today', 'custom-day');
    expect(cell('2026-03-01')).toHaveAttribute('data-weekend', 'true');
    expect(cell('2026-04-01')).toHaveAttribute('data-outside', 'true');
    expect(cell('2026-03-07')).not.toHaveClass('border-e');
    expect(screen.getAllByRole('columnheader')).toHaveLength(7);
  });

  it('can hide outside days, show week numbers and replace the day headers', () => {
    vi.setSystemTime(at('2026-03-04T12:00:00'));
    setup({
      showOutsideDays: false,
      showWeekNumbers: true,
      renderDayHeader: ({ day, isToday }) => `head ${day.getUTCDay()} ${isToday}`,
    });

    expect(cell('2026-04-01')).toHaveClass('invisible');
    expect(screen.getAllByRole('rowheader').length).toBeGreaterThan(3);
    expect(screen.getByText('head 3 true')).toBeInTheDocument();
  });

  it('hides weekend columns on request', () => {
    setup({ viewSettings: { weekends: false } });

    expect(screen.getAllByRole('columnheader')).toHaveLength(5);
    expect(document.querySelector('[data-weekend]')).toBeNull();
  });

  it('renders no rows when every weekday is a hidden weekend day', () => {
    setup({ viewSettings: { weekends: false }, weekendDays: [0, 1, 2, 3, 4, 5, 6] });

    expect(screen.queryAllByRole('gridcell')).toHaveLength(0);
    expect(screen.queryAllByRole('columnheader')).toHaveLength(0);
  });

  it('marks off days with the default marker, a custom one, or not at all', () => {
    const first = setup({ offDays: true });
    expect(cell('2026-03-21')).toHaveAttribute('data-off', 'true');
    expect(cell('2026-03-21')).toHaveClass('bg-muted/25');
    first.unmount();

    const second = setup({ offDays: { weekendDays: [3], className: 'closed' } });
    expect(cell('2026-03-18')).toHaveClass('closed');
    expect(cell('2026-03-21')).not.toHaveAttribute('data-off');
    second.unmount();

    setup({ offDays: { weekendDays: [3] }, viewSettings: { offDays: false } });
    expect(cell('2026-03-18')).not.toHaveAttribute('data-off');
  });

  it('flows with the page instead of filling its container', () => {
    setup({ scrollMode: 'page' });

    expect(element('[data-slot=event-calendar-month-body]').style.gridTemplateRows).toContain(
      'auto',
    );
  });

  it('renders on the server without reading the clock', () => {
    const html = renderToString(
      <EventCalendar timeZone="UTC" date={at('2026-03-18T12:00:00')}>
        <EventCalendarMonthView />
      </EventCalendar>,
    );

    expect(html).not.toContain('data-today');
  });
});

describe('EventCalendarMonthView interaction', () => {
  it('reports slot clicks and starts a create gesture on empty space only', () => {
    const onSlotClick = vi.fn();
    const beginCreate = vi.fn<(day: Date, allDay: boolean) => void>();
    hooks.beginCreate = beginCreate;
    vi.spyOn(performance, 'now').mockReturnValue(100_000);
    setup({
      onSlotClick,
      showDayAddButton: true,
      maxEventsPerCell: 1,
      defaultEvents: [
        timed('a', '2026-03-18', '09:00', '10:00'),
        timed('b', '2026-03-18', '11:00', '12:00'),
      ],
    });

    fireEvent.pointerDown(element('[data-slot=event-calendar-event]'));
    fireEvent.pointerDown(element('[data-slot=event-calendar-more]'));
    expect(beginCreate).not.toHaveBeenCalled();

    fireEvent.pointerDown(cell('2026-03-10'));
    fireEvent.pointerUp(window);
    expect(beginCreate).toHaveBeenCalledWith(at('2026-03-10T00:00:00'), true);

    // the click that trails a press on a chip is not a new slot
    fireEvent.click(cell('2026-03-10'));
    expect(onSlotClick).not.toHaveBeenCalled();

    vi.spyOn(performance, 'now').mockReturnValue(200_000);
    fireEvent.click(cell('2026-03-10'));
    fireEvent.click(element('[data-slot=event-calendar-day-add]', cell('2026-03-11')));

    expect(onSlotClick.mock.calls.map(([slot]) => slot)).toEqual([
      { date: at('2026-03-10T00:00:00'), allDay: true, view: 'month' },
      { date: at('2026-03-11T00:00:00'), allDay: true, view: 'month' },
    ]);
  });

  it('highlights a drafted day range and labels it once', () => {
    const { instance } = setup({ showDayAddButton: true });
    const draft: EventCalendarSlotDraft = {
      start: at('2026-03-10T00:00:00'),
      end: at('2026-03-12T00:00:00'),
      allDay: true,
      view: 'month',
    };
    expect(all('event-calendar-day-add').length).toBeGreaterThan(0);

    act(() => instance.internals.setSlotDraft(draft));
    act(() => instance.internals.setSlotDraft({ ...draft }));

    expect(cell('2026-03-10')).toHaveAttribute('data-draft', '');
    expect(cell('2026-03-11')).toHaveAttribute('data-draft', '');
    expect(cell('2026-03-12')).not.toHaveAttribute('data-draft');
    expect(all('event-calendar-slot-draft')).toHaveLength(2);
    expect(screen.getAllByText(/Mar 10/)).toHaveLength(1);
    expect(all('event-calendar-day-add')).toHaveLength(0);

    act(() => instance.internals.setSlotDraft({ ...draft, end: at('2026-03-11T00:00:00') }));
    expect(cell('2026-03-11')).not.toHaveAttribute('data-draft');

    act(() => instance.internals.setSlotDraft({ ...draft, allDay: false }));
    expect(all('event-calendar-slot-draft')).toHaveLength(0);
  });

  it('lets renderMonthCell wrap or keep the default content', () => {
    setup({
      renderMonthCell: ({ day, defaultContent }) =>
        day.getUTCDate() === 18 ? <span>custom cell</span> : defaultContent,
    });

    expect(screen.getByText('custom cell')).toBeInTheDocument();
    expect(all('event-calendar-month-day-number').length).toBe(41);
  });
});

describe('EventCalendarMonthView bars and overflow', () => {
  const events = [
    bar('long', '2026-03-09', '2026-03-13'),
    bar('second', '2026-03-10', '2026-03-12'),
    timed('a', '2026-03-10', '09:00', '10:00'),
  ];

  it('draws one bar per row span and rolls hidden ones into "+N more"', async () => {
    setup({ defaultEvents: events, maxEventsPerCell: 1 });
    const overlay = element('[data-slot=event-calendar-month-bar-overlay]');

    expect(chipTitles(overlay)).toEqual([expect.stringContaining('long')]);
    const trigger = within(cell('2026-03-10')).getByRole('button', { name: '+2 more' });
    fireEvent.click(trigger);

    const popover = await screen.findByRole('dialog', { name: 'Tuesday, March 10' });
    expect(chipTitles(popover)).toEqual([
      expect.stringContaining('second'),
      expect.stringContaining('a,'),
    ]);
    fireEvent.click(popover);
  });

  it('uses native scrollbars in the popover when asked', async () => {
    setup({ defaultEvents: events, maxEventsPerCell: 1, scrollbars: 'native' });

    fireEvent.click(within(cell('2026-03-10')).getByRole('button', { name: '+2 more' }));

    const popover = await screen.findByRole('dialog');
    expect(popover.querySelector('[data-ec-native-scroll]')).not.toBeNull();
    expect(chipTitles(popover)).toHaveLength(2);
  });

  it('lets onMoreClick veto the built-in popover', () => {
    const onMoreClick = vi.fn<NonNullable<EventCalendarProps['onMoreClick']>>(() => false);
    setup({ defaultEvents: events, maxEventsPerCell: 1, onMoreClick });

    fireEvent.click(within(cell('2026-03-10')).getByRole('button', { name: '+2 more' }));

    expect(onMoreClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('takes custom popover content and indicator text', async () => {
    setup({
      defaultEvents: events,
      maxEventsPerCell: 1,
      renderMoreIndicator: ({ count }) => `see ${count}`,
      renderMoreContent: ({ close }) => (
        <button type="button" onClick={close}>
          dismiss
        </button>
      ),
    });

    fireEvent.click(within(cell('2026-03-10')).getByRole('button', { name: 'see 2' }));
    const popover = await screen.findByRole('dialog', { name: 'Tuesday, March 10' });
    fireEvent.click(within(popover).getByRole('button', { name: 'dismiss' }));

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes the popover once a drag starts', async () => {
    const { instance } = setup({ defaultEvents: events, maxEventsPerCell: 1 });
    fireEvent.click(within(cell('2026-03-10')).getByRole('button', { name: '+2 more' }));
    await screen.findByRole('dialog');

    act(() => instance.internals.setDrag(dragOf(instance, 'a')));

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('places bars on the right columns when weekends are hidden', () => {
    setup({
      viewSettings: { weekends: false },
      defaultEvents: [
        bar('weekendOnly', '2026-03-14', '2026-03-16'),
        bar('across', '2026-03-12', '2026-03-17'),
      ],
    });

    const columns = all('event-calendar-month-bar-overlay').flatMap((overlay) =>
      [...overlay.children].map((child) =>
        child instanceof HTMLElement ? child.style.gridColumn : '',
      ),
    );
    expect(columns).toEqual(['4 / span 2', '1 / span 1']);
  });

  it('treats bars without layout fields as a single first-column day in lane one', () => {
    hooks.stripLayout = true;
    const { instance } = setup({
      defaultEvents: [bar('long', '2026-03-09', '2026-03-13')],
      maxEventsPerCell: 3,
    });
    const overlay = element('[data-slot=event-calendar-month-bar-overlay]');
    const first = overlay.firstElementChild;

    expect(first).toHaveStyle({ gridColumn: '1 / span 1', gridRow: '1' });
    moveTo(instance, 'long', '2026-03-09', '00:00', '23:00', { kind: 'resize-end' });
    expect(element('[data-slot=event-calendar-drag-ghost]')).toBeInTheDocument();
  });
});

describe('EventCalendarMonthView drag feedback', () => {
  const events = [
    timed('a', '2026-03-10', '09:00', '10:00'),
    timed('b', '2026-03-18', '08:00', '09:00'),
    timed('c', '2026-03-18', '11:00', '12:00'),
    bar('trip', '2026-03-03', '2026-03-05'),
  ];
  const order = (day: string): string[] =>
    [
      ...cell(day).querySelectorAll(
        '[data-slot=event-calendar-event], [data-slot=event-calendar-drop-placeholder]',
      ),
    ].map((node) => node.getAttribute('aria-label')?.charAt(0) ?? '_');

  it('slots a placeholder into the time-sorted position of the target day', () => {
    const { instance } = setup({ defaultEvents: events, maxEventsPerCell: 5 });

    moveTo(instance, 'a', '2026-03-18', '09:00', '10:00');

    expect(order('2026-03-18')).toEqual(['b', '_', 'c']);
    expect(cell('2026-03-18')).toHaveAttribute('data-drop-target', 'valid');
    moveTo(instance, 'a', '2026-03-18', '09:00', '10:00');

    moveTo(instance, 'a', '2026-03-18', '13:00', '14:00', { valid: false });
    expect(order('2026-03-18')).toEqual(['b', 'c', '_']);
    expect(element('[data-slot=event-calendar-drop-placeholder]')).toHaveAttribute(
      'data-drop-invalid',
      'true',
    );
    expect(all('event-calendar-month-bar-overlay')).toHaveLength(1);
  });

  it('shows no inline placeholder for a no-op move, a resize, a multi-day or all-day proposal', () => {
    const { instance } = setup({ defaultEvents: events, maxEventsPerCell: 5 });

    moveTo(instance, 'a', '2026-03-10', '13:00', '14:00');
    expect(all('event-calendar-drop-placeholder')).toHaveLength(0);
    moveTo(instance, 'a', '2026-03-18', '09:00', '10:00', { kind: 'resize-end' });
    expect(all('event-calendar-drop-placeholder')).toHaveLength(0);
    moveTo(instance, 'a', '2026-03-18', '09:00', '10:00', { proposedAllDay: true });
    expect(all('event-calendar-drop-placeholder')).toHaveLength(0);
    moveTo(instance, 'a', '2026-03-18', '09:00', '10:00', {
      proposedEnd: at('2026-03-20T10:00:00'),
    });
    expect(all('event-calendar-drop-placeholder')).toHaveLength(0);
  });

  it('turns "+N more" into the drop target when the chip would land in overflow', () => {
    const { instance } = setup({ defaultEvents: events, maxEventsPerCell: 1 });

    moveTo(instance, 'a', '2026-03-18', '13:00', '14:00');
    const more = within(cell('2026-03-18')).getByRole('button', { name: '+2 more' });
    expect(more).toHaveAttribute('data-drop-into', '');
    expect(more).not.toHaveAttribute('data-drop-invalid');

    moveTo(instance, 'a', '2026-03-18', '13:00', '14:00', { valid: false });
    expect(more).toHaveAttribute('data-drop-invalid', '');

    // landing first pushes the chips after it into the overflow instead
    moveTo(instance, 'a', '2026-03-18', '07:00', '08:00');
    expect(order('2026-03-18')).toEqual(['_']);
    expect(more).not.toHaveAttribute('data-drop-into');
    expect(more).toHaveTextContent('+2 more');
  });

  it('tints the placeholder and overflow target with the event color', () => {
    const { instance } = setup({
      maxEventsPerCell: 1,
      defaultEvents: events.map((event) => ({ ...event, color: 'red' })),
    });

    moveTo(instance, 'a', '2026-03-18', '07:00', '08:00');
    expect(
      element('[data-slot=event-calendar-drop-placeholder]').style.getPropertyValue(
        '--ec-event-color',
      ),
    ).toBe('red');
    moveTo(instance, 'a', '2026-03-18', '13:00', '14:00');
    expect(element('[data-drop-into]').style.getPropertyValue('--ec-event-color')).toBe('red');
  });

  it('carries a multi-day move as a faint bar ghost', () => {
    const { instance } = setup({ defaultEvents: events });

    moveTo(instance, 'trip', '2026-03-24', '00:00', '00:00', {
      proposedEnd: at('2026-03-26T00:00:00'),
    });
    const ghost = element('[data-slot=event-calendar-drag-ghost]');
    expect(ghost).toHaveAttribute('data-kind', 'move');
    expect(ghost).not.toHaveAttribute('data-drop-invalid');
    expect(ghost).toBeEmptyDOMElement();
    expect(ghost.style.getPropertyValue('--ec-event-color')).toBe('var(--color-primary)');
    expect(ghost.parentElement).toHaveStyle({ gridColumn: '3 / span 2' });

    moveTo(instance, 'trip', '2026-03-24', '00:00', '00:00', {
      proposedEnd: at('2026-03-26T00:00:00'),
      valid: false,
    });
    expect(element('[data-slot=event-calendar-drag-ghost]')).toHaveAttribute(
      'data-drop-invalid',
      'true',
    );
    expect(cell('2026-03-24')).toHaveAttribute('data-drop-target', 'invalid');
  });

  it('previews a resize across the rows it covers', () => {
    const { instance } = setup({
      defaultEvents: events.map((event) => ({ ...event, color: 'red' })),
    });

    moveTo(instance, 'trip', '2026-03-06', '00:00', '00:00', {
      kind: 'resize-end',
      proposedEnd: at('2026-03-10T00:00:00'),
    });

    const ghosts = all('event-calendar-drag-ghost');
    expect(ghosts).toHaveLength(2);
    expect(ghosts.map((ghost) => chipTitles(ghost).length)).toEqual([1, 1]);

    moveTo(instance, 'trip', '2026-03-06', '00:00', '00:00', {
      kind: 'resize-end',
      proposedEnd: at('2026-03-10T00:00:00'),
      valid: false,
    });
    expect(element('[data-slot=event-calendar-drag-ghost]')).toHaveAttribute(
      'data-drop-invalid',
      'true',
    );
  });

  it('draws no bar ghost for a span that only covers hidden weekend days', () => {
    const { instance } = setup({ defaultEvents: events, viewSettings: { weekends: false } });

    moveTo(instance, 'trip', '2026-03-14', '00:00', '00:00', {
      proposedEnd: at('2026-03-15T00:00:00'),
      kind: 'resize-end',
    });

    expect(all('event-calendar-drag-ghost')).toHaveLength(0);
  });

  it('draws no ghost for a range that ends before it starts', () => {
    const { instance } = setup({ defaultEvents: events });

    moveTo(instance, 'trip', '2026-03-12', '00:00', '00:00', {
      proposedEnd: at('2026-03-10T00:00:00'),
      kind: 'resize-end',
    });

    expect(all('event-calendar-drag-ghost')).toHaveLength(0);
  });

  it('ranks chips without a start minute at the start of the day', () => {
    hooks.stripLayout = true;
    const { instance } = setup({ defaultEvents: events, maxEventsPerCell: 5 });

    moveTo(instance, 'a', '2026-03-18', '07:00', '08:00');

    expect(order('2026-03-18')).toEqual(['b', 'c', '_']);
  });
});

describe('EventCalendarMonthView automatic event limit', () => {
  const events = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, index) =>
    timed(id, '2026-03-18', `0${index}:00`, `0${index}:30`),
  );
  const callbacks: (() => void)[] = [];

  beforeEach(() => {
    callbacks.length = 0;
    class RecordingObserver {
      public constructor(callback: () => void) {
        callbacks.push(callback);
      }
      public observe(): void {}
      public disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', RecordingObserver);
  });

  const measure = (laneHeight: number, contentHeight: number): void => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 0, laneHeight),
    );
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(contentHeight);
  };

  it('fits as many rows as the measured cell holds', () => {
    measure(20, 80);
    setup({ defaultEvents: events });

    // four rows fit, one of which is the indicator
    expect(chipTitles(cell('2026-03-18'))).toHaveLength(3);
    expect(cell('2026-03-18')).toHaveTextContent('+3 more');
  });

  it('keeps the fallback of three until the lane has a height, and ignores late callbacks', () => {
    const { unmount } = setup({ defaultEvents: events });

    expect(cell('2026-03-18')).toHaveTextContent('+4 more');
    unmount();
    act(() => callbacks.forEach((callback) => callback()));
  });

  it('keeps the fallback where ResizeObserver does not exist', () => {
    measure(20, 200);
    vi.stubGlobal('ResizeObserver', undefined);
    setup({ defaultEvents: events, scrollbars: 'native' });

    expect(cell('2026-03-18')).toHaveTextContent('+4 more');
  });

  it('keeps the fallback in page mode', () => {
    measure(20, 200);
    setup({ defaultEvents: events, scrollMode: 'page' });

    expect(chipTitles(cell('2026-03-18'))).toHaveLength(3);
  });

  it('reads the content padding and row gap', () => {
    measure(20, 90);
    const style = document.createElement('div').style;
    style.paddingTop = '10px';
    style.rowGap = '2px';
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(style);
    setup({ defaultEvents: events });

    expect(chipTitles(cell('2026-03-18'))).toHaveLength(3);
  });

  it('reserves the indicator row for a drop that overflows', () => {
    measure(20, 80);
    const { instance } = setup({
      defaultEvents: [...events, timed('z', '2026-03-10', '09:00', '10:00')],
    });

    moveTo(instance, 'z', '2026-03-18', '00:45', '01:00');

    expect(chipTitles(cell('2026-03-18'))).toHaveLength(2);
    expect(element('[data-slot=event-calendar-drop-placeholder]')).toBeInTheDocument();
  });
});

describe('EventCalendarMonthView focus restoration', () => {
  const events = [
    timed('a', '2026-03-18', '09:00', '10:00'),
    timed('b', '2026-03-18', '11:00', '12:00'),
  ];
  const chip = (title: string): HTMLElement =>
    screen.getByRole('button', { name: new RegExp(`^${title},`) });
  const reschedule = (instance: EventCalendarInstance<object>, day: string): void => {
    act(() =>
      instance.api.updateEvent('a', {
        start: at(`${day}T13:00:00`),
        end: at(`${day}T14:00:00`),
      }),
    );
  };

  it('hands focus to the chip that replaces a committed one, even in another cell', () => {
    const { instance } = setup({ defaultEvents: events, maxEventsPerCell: 5 });
    act(() => chip('a').focus());

    reschedule(instance, '2026-03-20');

    expect(cell('2026-03-20')).toContainElement(chip('a'));
    expect(chip('a')).toHaveFocus();
  });

  it('forgets a chip that was blurred while still mounted', () => {
    const { instance } = setup({ defaultEvents: events, maxEventsPerCell: 5 });
    act(() => chip('a').focus());
    act(() => chip('a').blur());

    reschedule(instance, '2026-03-20');

    expect(document.body).toHaveFocus();
  });

  it('leaves focus that already moved elsewhere', () => {
    const { instance } = setup({ defaultEvents: events, maxEventsPerCell: 5 });
    act(() => chip('a').focus());
    const other = document.createElement('input');
    document.body.append(other);

    act(() => {
      instance.api.updateEvent('a', {
        start: at('2026-03-20T13:00:00'),
        end: at('2026-03-20T14:00:00'),
      });
      other.focus();
    });

    expect(other).toHaveFocus();
    other.remove();
  });

  it('does not steal focus taken after the chip disappeared', () => {
    const { instance } = setup({ defaultEvents: events, maxEventsPerCell: 5 });
    act(() => chip('a').focus());
    reschedule(instance, '2027-03-20');
    const other = document.createElement('input');
    document.body.append(other);
    act(() => other.focus());

    reschedule(instance, '2026-03-20');

    expect(other).toHaveFocus();
    other.remove();
  });

  it('keeps the record when the blur comes from the chip being removed', () => {
    const { instance } = setup({ defaultEvents: events, maxEventsPerCell: 5 });
    const node = chip('a');
    act(() => node.focus());
    // jsdom fires no blur on removal; browsers do, once the node is detached
    Object.defineProperty(node, 'isConnected', { configurable: true, get: () => false });
    fireEvent.blur(node);
    Reflect.deleteProperty(node, 'isConnected');

    reschedule(instance, '2026-03-20');

    expect(chip('a')).toHaveFocus();
  });

  it('does nothing when the event is gone or the replacement is not rendered as a chip', () => {
    const { instance } = setup({
      defaultEvents: events,
      maxEventsPerCell: 5,
      renderMonthCell: ({ day, defaultContent }) =>
        day.getUTCDate() === 25 ? <span>hidden</span> : defaultContent,
    });
    act(() => chip('a').focus());

    reschedule(instance, '2026-03-25');
    expect(document.body).toHaveFocus();

    act(() => instance.api.removeEvent('a'));
    expect(document.body).toHaveFocus();
  });
});
