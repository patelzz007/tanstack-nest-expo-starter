import {
  EventCalendar,
  useEventCalendar,
  type EventCalendarInstance,
  type EventCalendarProps,
} from '@repo/ui/components/event-calendar/event-calendar';
import type * as CalendarModule from '@repo/ui/components/event-calendar/event-calendar';
import type * as DndModule from '@repo/ui/components/event-calendar/event-calendar-dnd';
import {
  EventCalendarResourceView,
  type EventCalendarResourceViewProps,
} from '@repo/ui/components/event-calendar/event-calendar-resource-view';
import type {
  CalendarEvent,
  EventCalendarDragState,
  EventCalendarResource,
  EventCalendarSegment,
  EventCalendarSlotDraft,
} from '@repo/ui/components/event-calendar/event-calendar-types';
import { act, fireEvent, render, screen } from '@testing-library/react';

const hooks = vi.hoisted(
  (): {
    stripMinutes: boolean;
    beginCreate: (day: Date, allDay: boolean) => void;
  } => ({ stripMinutes: false, beginCreate: () => {} }),
);

// The index always fills in minutes; dropping them shows the view's fallbacks.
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
    useEventCalendarDay: (day: Date) => {
      const result = actual.useEventCalendarDay(day);
      if (!hooks.stripMinutes) return result;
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
const DAY = at('2026-03-18T00:00:00');

const rooms: EventCalendarResource[] = [
  {
    id: 'floor',
    title: 'Floor',
    children: [
      { id: 'blue', title: 'Blue room' },
      { id: 'red', title: 'Red room' },
    ],
  },
];

const timed = (
  id: string,
  resourceId: string,
  from: string,
  to: string,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id,
  title: id,
  resourceId,
  start: at(`2026-03-18T${from}:00`),
  end: at(`2026-03-18T${to}:00`),
  ...extra,
});

const allDay = (id: string, resourceId: string): CalendarEvent => ({
  id,
  title: id,
  resourceId,
  start: DAY,
  end: at('2026-03-19T00:00:00'),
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

function setup(props: EventCalendarProps = {}, view: EventCalendarResourceViewProps = {}) {
  const captured: EventCalendarInstance<object>[] = [];
  const result = render(
    <EventCalendar
      timeZone="UTC"
      defaultDate={at('2026-03-18T12:00:00')}
      defaultView="resource"
      views={['resource']}
      resources={rooms}
      {...props}
    >
      <Probe onInstance={(instance) => captured.push(instance)} />
      <EventCalendarResourceView {...view} />
    </EventCalendar>,
  );
  const instance = captured.at(-1);
  if (!instance) throw new Error('no calendar instance');
  return { ...result, instance };
}

function element(selector: string): HTMLElement {
  const found = document.querySelector(selector);
  if (!(found instanceof HTMLElement)) throw new Error(`nothing matches ${selector}`);
  return found;
}

const all = (slot: string): Element[] => [...document.querySelectorAll(`[data-slot=${slot}]`)];
const column = (id: string): HTMLElement => element(`[data-ec-resource="${id}"]`);
const allDayCell = (index: number): HTMLElement => {
  const found = all('event-calendar-all-day-cell').at(index);
  if (!(found instanceof HTMLElement)) throw new Error('no all-day cell');
  return found;
};
const chips = (root: ParentNode): (string | null)[] =>
  [...root.querySelectorAll('[data-slot=event-calendar-event]')].map((chip) =>
    chip.getAttribute('aria-label'),
  );

function dragOf(
  instance: EventCalendarInstance<object>,
  eventId: string,
  from: string,
  to: string,
  patch: Partial<EventCalendarDragState> = {},
): EventCalendarDragState<object> {
  const occurrence = instance.api.getOccurrences().find((item) => item.eventId === eventId);
  if (!occurrence) throw new Error(`no occurrence of ${eventId}`);
  return {
    kind: 'move',
    occurrence,
    proposedStart: at(`2026-03-18T${from}:00`),
    proposedEnd: at(`2026-03-18T${to}:00`),
    proposedAllDay: false,
    proposedDayGranular: false,
    valid: true,
    ...patch,
  };
}

const setDrag = (
  instance: EventCalendarInstance<object>,
  drag: EventCalendarDragState<object>,
): void => {
  act(() => instance.internals.setDrag(drag));
};

const draft = (patch: Partial<EventCalendarSlotDraft> = {}): EventCalendarSlotDraft => ({
  start: at('2026-03-18T09:00:00'),
  end: at('2026-03-18T10:00:00'),
  allDay: false,
  view: 'resource',
  resourceId: 'blue',
  ...patch,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at('2026-03-18T12:00:00'));
  hooks.stripMinutes = false;
  hooks.beginCreate = () => {};
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('EventCalendarResourceView layout', () => {
  it('makes one labelled column per leaf resource', () => {
    setup();

    expect(screen.getAllByRole('group').map((group) => group.getAttribute('aria-label'))).toEqual([
      'Blue room',
      'Red room',
    ]);
    expect(all('event-calendar-resource-header').map((header) => header.textContent)).toEqual([
      'Blue room',
      'Red room',
    ]);
    expect(column('blue')).toHaveAttribute('data-today', 'true');
    expect(column('blue').style.height).toBe('calc(var(--ec-hour-height) * 24)');
  });

  it('leaves another day unmarked as today', () => {
    setup({ defaultDate: at('2026-03-20T12:00:00') });

    expect(column('blue')).not.toHaveAttribute('data-today');
  });

  it('keeps one empty track without resources', () => {
    setup({ resources: [] });

    expect(
      element('[data-slot=event-calendar-resource-header], .grid').style.gridTemplateColumns,
    ).toContain('repeat(1,');
  });

  it('takes a custom header, hours, interval and classes', () => {
    setup(
      {
        renderResourceHeader: ({ resource }) => `room ${resource.id}`,
        dayClassName: () => 'custom-day',
        todayClassName: 'custom-today',
      },
      { dayStartHour: 8, dayEndHour: 10, interval: 30, showAllDay: false, className: 'mine' },
    );

    expect(screen.getByText('room blue')).toBeInTheDocument();
    expect(column('blue')).toHaveClass('custom-day', 'custom-today');
    expect(column('blue').style.height).toBe('calc(var(--ec-hour-height) * 2)');
    expect(all('event-calendar-all-day-section')).toHaveLength(0);
    expect(element('[data-slot=event-calendar-resource-view]')).toHaveClass('mine');
  });

  it('flows with the page, or scrolls natively', () => {
    const page = setup({ scrollMode: 'page' });
    expect(all('scroll-area-viewport')).toHaveLength(0);
    page.unmount();

    setup({ scrollbars: 'native' });
    expect(element('[data-ec-native-scroll]')).toHaveAttribute('data-slot', 'scroll-area-viewport');
  });

  it('marks off days with the default or a custom marker', () => {
    const first = setup({ offDays: true, weekendDays: [3] });
    expect(column('blue')).toHaveClass('bg-muted/25');
    expect(allDayCell(0)).toHaveAttribute('data-off', 'true');
    first.unmount();

    const second = setup({ offDays: { weekendDays: [3], className: 'closed' } });
    expect(column('blue')).toHaveClass('closed');
    expect(allDayCell(0)).toHaveClass('closed');
    second.unmount();

    setup({ offDays: true, weekendDays: [3], viewSettings: { offDays: false } });
    expect(column('blue')).not.toHaveAttribute('data-off');
    expect(allDayCell(0)).not.toHaveAttribute('data-off');
  });

  it('lets the all-day section be replaced and feeds it the day bucket', () => {
    const { instance } = setup({
      defaultEvents: [allDay('holiday', 'blue')],
      renderAllDaySection: ({ days, segments }) => `${days.length} day, ${segments.length} events`,
    });

    expect(screen.getByText('1 day, 1 events')).toBeInTheDocument();
    act(() => instance.api.addEvent(allDay('fair', 'red')));
    expect(screen.getByText('1 day, 2 events')).toBeInTheDocument();
    act(() => instance.api.updateEvent('fair', { title: 'Fair' }));
    act(() => instance.api.removeEvent('fair'));
    act(() => instance.api.removeEvent('holiday'));
    expect(screen.getByText('1 day, 0 events')).toBeInTheDocument();
  });

  it('puts each all-day event under its own resource', () => {
    setup({ defaultEvents: [allDay('holiday', 'red')] });

    expect(chips(allDayCell(0))).toEqual([]);
    expect(chips(allDayCell(1))).toEqual(['holiday, All day']);
  });
});

describe('EventCalendarResourceView scrolling', () => {
  const scrolls = (): ReturnType<typeof vi.spyOn> => vi.spyOn(Element.prototype, 'scrollTo');

  it('scrolls to the configured hour and follows api.scrollToTime', () => {
    const scrollTo = scrolls();
    const { instance, unmount } = setup({ scrollToHour: 2 });

    // 64px per hour row when the gutter has no measurable height
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 2 * 64 - 12 });
    act(() => instance.api.scrollToTime(180));
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 3 * 64 - 12 });
    act(() => instance.api.scrollToTime(at('2026-03-18T04:30:00')));
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 4.5 * 64 - 12 });

    unmount();
    scrollTo.mockClear();
    instance.api.scrollToTime(60);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('measures the gutter row and never scrolls above the top', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 0, 30));
    const scrollTo = scrolls();
    const { instance } = setup({ scrollToHour: 2 }, { dayStartHour: 1 });

    expect(scrollTo).toHaveBeenLastCalledWith({ top: 30 - 12 });
    act(() => instance.api.scrollToTime(0));
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });
  });

  it('mirrors a classic scrollbar width onto the view', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(85);
    setup({ scrollbars: 'native' });

    expect(
      element('[data-slot=event-calendar-resource-view]').style.getPropertyValue(
        '--ec-scrollbar-w',
      ),
    ).toBe('15px');
  });

  it('copes with a renamed root and an empty hour range', () => {
    const scrollTo = scrolls();
    const view = { dayStartHour: 9, dayEndHour: 9, 'data-slot': 'renamed' };
    setup({}, view);

    expect(scrollTo).toHaveBeenCalled();
    expect(element('[data-slot=renamed]').style.getPropertyValue('--ec-scrollbar-w')).toBe('');
  });
});

describe('EventCalendarResourceView chips', () => {
  it('packs overlapping events side by side within their resource', () => {
    setup({
      defaultEvents: [
        timed('a', 'blue', '09:00', '10:00'),
        timed('b', 'blue', '09:30', '10:30', { zIndex: 99 }),
        timed('short', 'blue', '12:00', '12:15'),
        timed('other', 'red', '09:00', '10:00'),
      ],
    });
    const wrappers = [...column('blue').querySelectorAll('[data-slot=event-calendar-event]')].map(
      (chip) => chip.parentElement,
    );

    expect(chips(column('blue'))).toHaveLength(3);
    expect(chips(column('red'))).toEqual(['other, 9:00 AM - 10:00 AM']);
    expect(wrappers.map((node) => node?.style.getPropertyValue('--ec-z'))).toEqual([
      '10',
      '99',
      '10',
    ]);
    expect(wrappers.at(1)?.style.left).toContain('0.5');
    expect(column('blue').querySelector('[data-slot=event-calendar-event]')).toHaveClass('ring-1');
    expect(column('red').querySelector('[data-slot=event-calendar-event]')).not.toHaveClass(
      'ring-1',
    );
  });

  it('clips to the visible hours and drops events outside them', () => {
    setup(
      {
        defaultEvents: [
          timed('early', 'blue', '06:00', '07:00'),
          timed('late', 'blue', '18:00', '19:00'),
          timed('straddle', 'blue', '07:00', '09:00'),
        ],
      },
      { dayStartHour: 8, dayEndHour: 17 },
    );

    expect(chips(column('blue'))).toEqual(['straddle, 7:00 AM - 9:00 AM']);
    const wrapper = column('blue').querySelector('[data-slot=event-calendar-event]')?.parentElement;
    expect(wrapper?.style.top).toBe('calc(var(--ec-hour-height) * 0)');
    expect(wrapper?.style.height).toBe('calc(var(--ec-hour-height) * 1)');
  });

  it('places a segment without minutes at the start of the visible hours', () => {
    hooks.stripMinutes = true;
    setup({ defaultEvents: [timed('a', 'blue', '09:00', '10:00')] });
    expect(chips(column('blue'))).toEqual([]);
  });
});

describe('EventCalendarResourceView slot clicks', () => {
  it('reports the snapped time under the pointer', () => {
    const onSlotClick = vi.fn();
    vi.spyOn(performance, 'now').mockReturnValue(100_000);
    setup({ onSlotClick, defaultEvents: [timed('a', 'blue', '09:00', '10:00')] });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 100, 0, 1440),
    );

    fireEvent.click(column('blue'), { clientY: 100 + 9 * 60 + 2 });
    fireEvent.click(column('red'), { clientY: 0 });
    fireEvent.click(column('red'), { clientY: 5000 });
    fireEvent.click(element('[data-slot=event-calendar-event]'));

    expect(onSlotClick.mock.calls.map(([slot]) => slot)).toEqual([
      {
        date: at('2026-03-18T09:00:00'),
        end: at('2026-03-18T09:30:00'),
        allDay: false,
        view: 'resource',
        resourceId: 'blue',
      },
      expect.objectContaining({ date: DAY, resourceId: 'red' }),
      expect.objectContaining({ date: at('2026-03-18T23:30:00') }),
    ]);
  });

  it('starts no gesture from something inside a column or all-day cell', () => {
    const beginCreate = vi.fn<(day: Date, allDay: boolean) => void>();
    hooks.beginCreate = beginCreate;
    const { instance } = setup({ defaultEvents: [timed('a', 'blue', '09:00', '10:00')] });
    setDrag(instance, dragOf(instance, 'a', '00:00', '23:00', { proposedDayGranular: true }));
    const wrapper = column('blue').querySelector('[data-slot=event-calendar-event]')?.parentElement;
    if (!wrapper) throw new Error('no chip wrapper');

    fireEvent.pointerDown(wrapper);
    fireEvent.pointerDown(element('[data-slot=event-calendar-drop-indicator]'));

    expect(beginCreate).not.toHaveBeenCalled();
  });

  it('reports all-day clicks and ignores the click after a chip press', () => {
    const onSlotClick = vi.fn();
    const beginCreate = vi.fn<(day: Date, allDay: boolean) => void>();
    hooks.beginCreate = beginCreate;
    vi.spyOn(performance, 'now').mockReturnValue(200_000);
    setup({ onSlotClick, defaultEvents: [allDay('holiday', 'blue')] });
    const chip = element('[data-slot=event-calendar-event]');

    fireEvent.pointerDown(chip);
    fireEvent.pointerUp(window);
    expect(beginCreate).not.toHaveBeenCalled();
    fireEvent.click(allDayCell(0));
    fireEvent.click(column('blue'));
    fireEvent.click(chip);
    expect(onSlotClick).not.toHaveBeenCalled();

    vi.spyOn(performance, 'now').mockReturnValue(300_000);
    fireEvent.pointerDown(allDayCell(1));
    fireEvent.pointerUp(window);
    fireEvent.pointerDown(column('red'));
    fireEvent.pointerUp(window);
    fireEvent.pointerDown(element('[data-slot=event-calendar-event]'));
    fireEvent.pointerUp(window);
    vi.spyOn(performance, 'now').mockReturnValue(400_000);
    fireEvent.click(allDayCell(1));

    expect(beginCreate.mock.calls).toEqual([
      [DAY, true],
      [DAY, false],
    ]);
    expect(onSlotClick).toHaveBeenCalledWith(
      { date: DAY, allDay: true, view: 'resource', resourceId: 'red' },
      expect.anything(),
    );
  });
});

describe('EventCalendarResourceView drag feedback', () => {
  const events = [
    timed('a', 'blue', '09:00', '10:00'),
    timed('painted', 'blue', '14:00', '15:00', { color: 'red' }),
  ];
  const ghost = (): HTMLElement => element('[data-slot=event-calendar-drag-ghost]');

  it('shows a move ghost in the proposed resource column', () => {
    const { instance } = setup({ defaultEvents: events });

    setDrag(instance, dragOf(instance, 'a', '11:00', '12:00', { proposedResourceId: 'red' }));

    expect(column('red')).toContainElement(ghost());
    expect(column('red')).toHaveAttribute('data-drop-target', 'valid');
    expect(column('blue')).not.toHaveAttribute('data-drop-target');
    expect(ghost()).toBeEmptyDOMElement();
    expect(ghost()).not.toHaveAttribute('data-drop-invalid');
    expect(ghost().style.top).toBe('calc(var(--ec-hour-height) * 11)');
    expect(ghost().style.getPropertyValue('--ec-event-color')).toBe('var(--color-primary)');

    setDrag(
      instance,
      dragOf(instance, 'a', '11:00', '12:00', { proposedResourceId: 'red', valid: false }),
    );
    expect(column('red')).toHaveAttribute('data-drop-target', 'invalid');
    expect(ghost()).toHaveAttribute('data-drop-invalid', 'true');
  });

  it('previews a resize in the event own column', () => {
    const { instance } = setup({ defaultEvents: events });

    setDrag(instance, dragOf(instance, 'painted', '14:00', '16:00', { kind: 'resize-end' }));
    setDrag(instance, dragOf(instance, 'painted', '14:00', '16:00', { kind: 'resize-end' }));
    expect(column('blue')).toContainElement(ghost());
    expect(chips(ghost())).toEqual(['painted, 2:00 PM - 4:00 PM']);
    expect(ghost().style.getPropertyValue('--ec-event-color')).toBe('red');

    setDrag(
      instance,
      dragOf(instance, 'painted', '14:00', '14:15', { kind: 'resize-end', valid: false }),
    );
    expect(ghost()).toHaveAttribute('data-drop-invalid', 'true');
    expect(chips(ghost())).toEqual(['painted, 2:00 PM - 2:15 PM']);
  });

  it('shows no column ghost for day-granular or out-of-hours proposals', () => {
    const { instance } = setup({ defaultEvents: events }, { dayStartHour: 8, dayEndHour: 17 });

    setDrag(instance, dragOf(instance, 'a', '06:00', '07:00'));
    expect(all('event-calendar-drag-ghost')).toHaveLength(0);
    setDrag(instance, dragOf(instance, 'a', '11:00', '12:00', { proposedDayGranular: true }));
    expect(all('event-calendar-drag-ghost')).toHaveLength(0);
  });

  it('marks the all-day cells a day-granular proposal covers', () => {
    const { instance } = setup({ defaultEvents: events });
    const day = { proposedDayGranular: true };

    setDrag(instance, dragOf(instance, 'a', '00:00', '23:00', day));
    expect(allDayCell(0)).toHaveAttribute('data-drop-target', 'valid');
    expect(all('event-calendar-drop-indicator')).toHaveLength(2);

    setDrag(instance, dragOf(instance, 'a', '00:00', '23:00', { ...day, valid: false }));
    expect(allDayCell(0)).toHaveAttribute('data-drop-target', 'invalid');

    setDrag(
      instance,
      dragOf(instance, 'a', '00:00', '23:00', {
        ...day,
        proposedStart: at('2026-03-20T00:00:00'),
        proposedEnd: at('2026-03-21T00:00:00'),
      }),
    );
    expect(all('event-calendar-drop-indicator')).toHaveLength(0);
    expect(allDayCell(0)).not.toHaveAttribute('data-drop-target');
  });
});

describe('EventCalendarResourceView slot draft', () => {
  const box = (): HTMLElement => element('[data-slot=event-calendar-slot-draft]');

  it('draws and labels a timed draft in its own column', () => {
    const { instance } = setup();

    act(() => instance.internals.setSlotDraft(draft()));
    act(() => instance.internals.setSlotDraft(draft()));

    expect(all('event-calendar-slot-draft')).toHaveLength(1);
    expect(column('blue')).toContainElement(box());
    expect(box()).toHaveTextContent('9:00 AM');
    expect(box().style.top).toBe('calc(var(--ec-hour-height) * 9)');

    act(() => instance.internals.setSlotDraft(draft({ end: at('2026-03-18T11:00:00') })));
    expect(box()).toHaveTextContent('11:00 AM');
  });

  it('draws nothing for a draft outside the visible hours', () => {
    const { instance } = setup({}, { dayStartHour: 12 });

    act(() => instance.internals.setSlotDraft(draft()));

    expect(all('event-calendar-slot-draft')).toHaveLength(0);
  });

  it('highlights every all-day cell for an all-day draft covering the day', () => {
    const { instance } = setup();
    const covering = draft({ allDay: true, start: DAY, end: at('2026-03-19T00:00:00') });

    act(() => instance.internals.setSlotDraft(covering));
    expect(allDayCell(0).className).toContain('bg-primary');
    expect(allDayCell(1).className).toContain('bg-primary');
    expect(all('event-calendar-slot-draft')).toHaveLength(0);

    act(() =>
      instance.internals.setSlotDraft({
        ...covering,
        start: at('2026-03-20T00:00:00'),
        end: at('2026-03-21T00:00:00'),
      }),
    );
    expect(allDayCell(0).className).not.toContain('bg-primary');
  });
});
