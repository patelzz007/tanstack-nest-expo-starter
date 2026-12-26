import {
  ALL_VIEWS,
  BASE_VIEWS,
  EventCalendar,
  useEventCalendar,
  useEventCalendarDay,
  useEventCalendarInteractions,
  useEventCalendarNavigation,
  useEventCalendarOccurrences,
  useEventCalendarSelection,
  useEventCalendarSelector,
  useEventCalendarSettings,
  useEventCalendarState,
  useEventCalendarView,
  useEventCalendarViewConfig,
  useEventCalendarViewContext,
  useEventCalendarViewSettings,
  useEventCalendarWeek,
  type EventCalendarApi,
  type EventCalendarInstance,
  type EventCalendarProps,
  type UseEventCalendarStateOptions,
} from '@repo/ui/components/event-calendar/event-calendar';
import type {
  CalendarEvent,
  EventCalendarDateRange,
  EventCalendarProposedUpdate,
  EventCalendarState,
  EventCalendarUpdateResult,
} from '@repo/ui/components/event-calendar/event-calendar-types';
import { act, render, renderHook, screen, type RenderHookResult } from '@testing-library/react';
import { de } from 'date-fns/locale';
import { createRef } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

// "Today" must not depend on the day the suite runs. Only Date is faked, so timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const at = (iso: string): Date => new Date(`${iso}Z`);
const march18 = at('2026-03-18T12:00:00');

const standup: CalendarEvent = {
  id: '1',
  title: 'Standup',
  start: at('2026-03-18T09:00:00'),
  end: at('2026-03-18T10:00:00'),
};
const offsite: CalendarEvent = {
  id: '2',
  title: 'Offsite',
  start: at('2026-03-18T00:00:00'),
  end: at('2026-03-21T00:00:00'),
  allDay: true,
};

const base: UseEventCalendarStateOptions = {
  timeZone: 'UTC',
  defaultDate: march18,
  defaultEvents: [standup],
};

const headless = (
  options: UseEventCalendarStateOptions = {},
): RenderHookResult<EventCalendarInstance, UseEventCalendarStateOptions> =>
  renderHook((props: UseEventCalendarStateOptions) => useEventCalendarState(props), {
    initialProps: { ...base, ...options },
  });

const wrapperFor = (props: EventCalendarProps) =>
  function Wrapper({ children }: { children: React.ReactNode }): React.JSX.Element {
    return (
      <EventCalendar {...base} {...props}>
        {children}
      </EventCalendar>
    );
  };

function inCalendar<T>(
  hook: () => T,
  props: EventCalendarProps = {},
): RenderHookResult<T, undefined> {
  return renderHook<T, undefined>(hook, { wrapper: wrapperFor(props) });
}

const range = (from: string, to: string): EventCalendarDateRange => ({
  start: at(`${from}T00:00:00`),
  end: at(`${to}T00:00:00`),
});
const ids = (items: { eventId: string }[]): string[] => items.map((item) => item.eventId);
const iso = (date: Date): string => date.toISOString().slice(0, 10);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('useEventCalendarState defaults', () => {
  it('resolves settings and an initial month', () => {
    const { result } = renderHook(() => useEventCalendarState());
    const { settings } = result.current;
    const state = result.current.getState();

    expect(state).toMatchObject({ view: 'month', dayCount: 3, events: [], loading: false });
    expect(state.interactions).toEqual({ drag: true, resize: true, selectSlot: true });
    expect(state.datePending).toBe(false);
    expect(settings.views).toBe(BASE_VIEWS);
    expect(settings.weekStartsOn).toBe(0);
    expect(settings.weekendDays).toEqual([0, 6]);
    expect(settings.timeZone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(settings.getEventPriority(standup)).toBe(0);
  });

  it('adds the resource view with resources and takes the locale week start', () => {
    const { result } = headless({ resources: [{ id: 'a', title: 'A' }], locale: de });

    expect(result.current.settings.views).toBe(ALL_VIEWS);
    expect(result.current.settings.weekStartsOn).toBe(1);
    expect(headless({ locale: de, weekStartsOn: 6 }).result.current.settings.weekStartsOn).toBe(6);
  });

  it('orders by priority, then by time, reusing one comparator per resolver', () => {
    const urgent: CalendarEvent = { ...standup, id: 'urgent', priority: 5 };
    const { result, rerender } = headless({ defaultEvents: [standup, urgent] });
    const { eventOrder } = result.current.settings;

    expect(ids(result.current.api.getOccurrences())).toEqual(['urgent', '1']);
    rerender({ ...base });
    expect(result.current.settings.eventOrder).toBe(eventOrder);
  });

  it('falls back to the first view, warning once outside production', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { result } = headless({ views: ['week'], defaultView: 'day' });

    expect(result.current.getState().view).toBe('week');
    act(() => result.current.api.setView('day'));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(headless({ views: [], defaultView: 'agenda' }).result.current.getState().view).toBe(
      'month',
    );

    warn.mockClear();
    vi.stubEnv('NODE_ENV', 'production');
    headless({ views: ['week'], defaultView: 'agenda' });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('navigation and view api', () => {
  it('steps, jumps and reports uncontrolled changes', () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    const onViewChange = vi.fn();
    const onDayCountChange = vi.fn();
    const { result } = headless({ onDateChange, onViewChange, onDayCountChange });
    const { api } = result.current;
    const month = (): number => result.current.getState().date.getUTCMonth();

    act(() => api.next());
    expect(month()).toBe(3);
    act(() => api.prev());
    expect(month()).toBe(2);
    act(() => api.goTo(at('2026-07-01T00:00:00')));
    expect(month()).toBe(6);
    act(() => api.today());
    expect(result.current.getState().date.getTime()).toBeCloseTo(Date.now(), -4);
    act(() => api.setView('days', { dayCount: 0 }));
    expect(result.current.getState()).toMatchObject({ view: 'days', dayCount: 1 });
    act(() => api.setDayCount(4));
    expect(result.current.getState().dayCount).toBe(4);
    act(() => api.setView('week'));

    expect(onViewChange.mock.calls).toEqual([['days'], ['week']]);
    expect(onDayCountChange.mock.calls).toEqual([[1], [4]]);
    expect(onDateChange).toHaveBeenCalledTimes(4);
    expect(iso(api.getActiveRange().start)).toBe(iso(api.getVisibleRange().start));
    expect(api.toZoned(march18).getTime()).toBe(march18.getTime());
  });

  it('only reports changes to controlled fields, and follows new props', () => {
    const onViewChange = vi.fn();
    const onRangeChange = vi.fn();
    const props: UseEventCalendarStateOptions = {
      ...base,
      view: 'month',
      date: march18,
      onViewChange,
      onRangeChange,
    };
    const { result, rerender } = headless(props);
    const listener = vi.fn();
    const unsubscribe = result.current.subscribe(listener);

    act(() => result.current.api.setView('week'));
    expect(onViewChange).toHaveBeenCalledWith('week');
    expect(result.current.getState().view).toBe('month');
    expect(listener).not.toHaveBeenCalled();

    const before = result.current.getState();
    rerender(props);
    expect(result.current.getState()).toBe(before);

    rerender({ ...props, view: 'week' });
    expect(result.current.getState().view).toBe('week');
    expect(listener).toHaveBeenCalledTimes(1);
    rerender({ ...props, view: 'week', dayStartHour: 8 });
    expect(result.current.settings.dayStartHour).toBe(8);
    expect(result.current.internals.getSettingsVersion()).toBe(1);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(onRangeChange.mock.calls.map(([info]) => info.view)).toEqual(['month', 'week']);

    unsubscribe();
    rerender(props);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('merges controlled interactions once per input', () => {
    const interactions = { drag: false };
    const { result, rerender } = headless({ interactions });
    const first = result.current.getState().interactions;

    rerender({ ...base, interactions, loading: true });

    expect(first).toEqual({ drag: false, resize: true, selectSlot: true });
    expect(result.current.getState().interactions).toBe(first);
  });

  it('stores interaction, view-setting and selection changes', () => {
    const onInteractionsChange = vi.fn();
    const onViewSettingsChange = vi.fn();
    const { result } = headless({
      defaultInteractions: { resize: false },
      defaultViewSettings: { weekends: false },
      onInteractionsChange,
      onViewSettingsChange,
    });
    const { api } = result.current;
    const state = (): EventCalendarState => result.current.getState();

    act(() => api.setInteractions({ drag: false }));
    act(() => api.setViewSettings({ offDays: true }));
    expect(state().interactions).toEqual({ drag: false, resize: false, selectSlot: true });
    expect(state().viewSettings).toEqual({ weekends: false, offDays: true });
    expect(onInteractionsChange).toHaveBeenCalledTimes(1);
    expect(onViewSettingsChange).toHaveBeenCalledTimes(1);

    const slot = { start: march18, end: march18, allDay: false };
    act(() => api.select({ slot }));
    act(() => api.select({ eventKeys: ['a'] }));
    expect(state().selection).toEqual({ eventKeys: ['a'], slot });
    act(() => api.selectEvent('b', { additive: true }));
    act(() => api.selectEvent('a', { additive: true }));
    expect(state().selection.eventKeys).toEqual(['b']);
    act(() => api.selectEvent('c'));
    expect(state().selection.eventKeys).toEqual(['c']);
    act(() => api.select({ slot: null }));
    expect(state().selection.slot).toBeNull();
    act(() => api.clearSelection());
    expect(state().selection).toEqual({ eventKeys: [], slot: null });
  });
});

describe('event api', () => {
  const key = `1::${standup.start.toISOString()}`;
  const later = at('2026-03-19T09:00:00');
  const laterEnd = at('2026-03-19T10:00:00');
  const movedKey = `1::${later.toISOString()}`;

  it('reads, adds, patches and removes events', () => {
    const { result } = headless();
    const { api } = result.current;

    act(() => api.addEvent(offsite));
    expect(api.getEvents()).toHaveLength(2);
    act(() => api.updateEvent('1', { title: 'Sync' }));
    expect(api.getEvent('1')?.title).toBe('Sync');
    act(() => api.updateEvent('missing', { title: 'x' }));
    act(() => api.removeEvent('2'));
    expect(api.getEvents().map((event) => event.title)).toEqual(['Sync']);
    act(() => api.setEvents([]));
    expect(api.getEvents()).toEqual([]);
  });

  it('keeps a moved event selected, leaving other selections alone', () => {
    const { result } = headless({ defaultSelection: { eventKeys: [key, 'other'], slot: null } });
    const { api } = result.current;

    act(() => api.updateEvent('1', { start: later, end: laterEnd }));
    expect(result.current.getState().selection.eventKeys).toEqual([movedKey, 'other']);
    // An end-only change keeps the key; an unselected key is not remapped.
    act(() => api.updateEvent('1', { end: at('2026-03-19T11:00:00') }));
    act(() => api.clearSelection());
    act(() => api.updateEvent('1', { start: standup.start }));
    expect(result.current.getState().selection.eventKeys).toEqual([]);
  });

  it.each<[string, EventCalendarUpdateResult, string]>([
    ['accepts on void', undefined, later.toISOString()],
    ['accepts on true', true, later.toISOString()],
    ['takes an adjustment', { start: march18 }, march18.toISOString()],
    ['keeps what an adjustment omits', { end: laterEnd }, later.toISOString()],
  ])('runs timing changes through onEventUpdate, which %s', (_name, answer, start) => {
    const onEventUpdate = vi.fn((): EventCalendarUpdateResult => answer);
    const { result } = headless({
      onEventUpdate,
      defaultSelection: { eventKeys: [key], slot: null },
    });
    const { api } = result.current;

    act(() => api.updateEvent('1', { start: later, end: laterEnd, title: 'Moved' }));

    expect(onEventUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'api', occurrence: null, allDay: false }),
    );
    expect(api.getEvent('1')).toMatchObject({ title: 'Moved', start: at(start.slice(0, -1)) });
    expect(result.current.getState().selection.eventKeys).toEqual([`1::${start}`]);
  });

  it('discards a rejected change', () => {
    const { result } = headless({ onEventUpdate: () => false });

    act(() => result.current.api.updateEvent('1', { allDay: true }));

    expect(result.current.api.getEvent('1')?.allDay).toBeUndefined();
  });

  it('commits a gesture proposal with its resource and occurrence key', () => {
    const { result } = headless({
      defaultEvents: [standup, offsite],
      defaultSelection: { eventKeys: ['k'], slot: null },
    });
    const update: EventCalendarProposedUpdate = {
      event: standup,
      occurrence: null,
      start: later,
      end: laterEnd,
      allDay: false,
      resourceId: 'room',
      source: 'drag',
    };
    const [occurrence] = result.current.api.getOccurrences();

    act(() => {
      expect(result.current.internals.applyProposedUpdate(update)).toEqual({
        start: later,
        end: laterEnd,
        allDay: false,
      });
    });
    expect(result.current.api.getEvent('1')?.resourceId).toBe('room');
    expect(result.current.api.getEvent('2')).toBe(offsite);

    act(() => result.current.api.select({ eventKeys: ['k'] }));
    act(() => {
      result.current.internals.applyProposedUpdate({
        ...update,
        occurrence: occurrence ? { ...occurrence, key: 'k' } : null,
      });
    });
    expect(result.current.getState().selection.eventKeys).toEqual([movedKey]);

    // An event that is not stored has no key to remap.
    act(() => {
      result.current.internals.applyProposedUpdate({
        ...update,
        event: { ...standup, id: 'gone' },
      });
    });
    expect(result.current.api.getEvents()).toHaveLength(2);
  });

  it('expands occurrences for the grid, a range or a day, caching by input', () => {
    const { result, rerender } = headless({ defaultEvents: [standup, offsite] });
    const { api } = result.current;

    expect(ids(api.getOccurrences())).toEqual(['2', '1']);
    expect(api.getOccurrences()).toBe(api.getOccurrences());
    expect(ids(api.getOccurrences(range('2026-03-19', '2026-03-20')))).toEqual(['2']);
    const outside = range('2026-06-01', '2026-07-01');
    const cached = api.getOccurrences(outside);
    expect(cached).toEqual([]);
    expect(api.getOccurrences(outside)).toBe(cached);
    rerender({ ...base, timeZone: 'Europe/Paris' });
    expect(api.getOccurrences(outside)).not.toBe(cached);

    expect(ids(api.getOccurrencesForDay(march18))).toEqual(['2', '1']);
    expect(api.getOccurrencesForDay(at('2026-03-02T00:00:00'))).toEqual([]);
    expect(
      ids(api.findOverlapping({ ...range('2026-03-18', '2026-03-19'), excludeEventId: '2' })),
    ).toEqual(['1']);
  });

  it('lists a day occurrence once when it is in both lanes', () => {
    const twice: CalendarEvent = { ...standup, id: 'twice' };
    const { result } = headless({
      defaultEvents: [standup, twice],
      getOccurrences: (event) => [
        { start: event.start, end: event.end },
        { start: event.start, end: event.end },
      ],
    });

    expect(ids(result.current.api.getOccurrencesForDay(march18))).toEqual(['1', 'twice']);
  });
});

describe('internals', () => {
  it('holds drag, draft, scroll handler and root element', () => {
    const { result } = headless();
    const { internals, api } = result.current;
    const scroll = vi.fn();
    const element = document.createElement('div');
    const draft = {
      ...range('2026-03-18', '2026-03-19'),
      allDay: true,
      view: 'month',
    } satisfies Parameters<typeof internals.setSlotDraft>[0];

    act(() => internals.setSlotDraft(draft));
    expect(result.current.getState().slotDraft).toBe(draft);
    act(() => internals.setDrag(null));
    expect(result.current.getState().drag).toBeNull();

    api.scrollToTime(60);
    internals.registerScrollHandler(scroll);
    api.scrollToTime(90);
    expect(scroll.mock.calls).toEqual([[90]]);

    internals.setRootEl(element);
    expect(internals.getRootEl()).toBe(element);
  });
});

describe('server rendering and hydration', () => {
  const Probe = (): React.JSX.Element => {
    const { title, isToday } = useEventCalendarNavigation();
    const day = useEventCalendarDay(march18);
    return <span>{`${title}|${String(isToday)}|${String(day.isToday)}`}</span>;
  };

  it('computes no dates on the server and opens on the client', async () => {
    const onRangeChange = vi.fn();
    const tree = (
      <EventCalendar timeZone="UTC" onRangeChange={onRangeChange}>
        <Probe />
      </EventCalendar>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(tree);
    expect(container).toHaveTextContent('|false|false');
    document.body.append(container);

    const root = await act(async () => hydrateRoot(container, tree));

    expect(container.textContent).toMatch(/\w+ \d{4}\|true\|/);
    expect(onRangeChange).toHaveBeenCalled();
    act(() => root.unmount());
    container.remove();
  });
});

describe('the <EventCalendar> host', () => {
  it('adopts an instance, warning about ignored options, and exposes the api', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const apiRef = createRef<EventCalendarApi>();
    const { result } = headless();
    const Title = (): React.JSX.Element => (
      <span>{useEventCalendar().getState().events.length}</span>
    );

    render(
      <EventCalendar calendar={result.current} apiRef={apiRef} defaultView="week">
        <Title />
      </EventCalendar>,
    );

    expect(apiRef.current).toBe(result.current.api);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(result.current.internals.getRootEl()).toHaveAttribute('data-slot', 'event-calendar');
    expect(result.current.getState().view).toBe('month');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('option props are ignored'));
    warn.mockClear();
    render(<EventCalendar calendar={result.current} />);
    expect(warn).not.toHaveBeenCalled();
  });

  it('splits its props between options, view config and the element', () => {
    const { container } = render(
      <EventCalendar
        {...base}
        render={<section />}
        className="own-hook"
        data-testid="root"
        interval={undefined}
        scrollToHour={3}
      >
        <Config />
      </EventCalendar>,
    );
    const root = screen.getByTestId('root');

    expect(root.tagName).toBe('SECTION');
    expect(root).toHaveClass('own-hook', 'flex');
    expect(root).not.toHaveAttribute('scrolltohour');
    expect(container).toHaveTextContent('60/3');
    expect(container.querySelector('[data-slot=event-calendar-announcer]')).toHaveAttribute(
      'aria-live',
      'polite',
    );
  });
});

function Config(): React.JSX.Element {
  const config = useEventCalendarViewConfig();
  return <span>{`${config.interval}/${config.scrollToHour}`}</span>;
}

describe('hooks outside a calendar', () => {
  it('throw with a pointer to the fix', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(() => useEventCalendar())).toThrow(
      'must be used within <EventCalendar>',
    );
    expect(() => renderHook(() => useEventCalendarSelector((state) => state.view))).toThrow(
      'explicit `calendar` option',
    );
    expect(() => renderHook(() => useEventCalendarViewContext())).toThrow('inside a calendar view');
  });

  it('select from an explicit calendar with its own equality', () => {
    const { result } = headless();
    const isEqual = vi.fn((a: Date[], b: Date[]) => a.length === b.length);
    const selected = renderHook(() =>
      useEventCalendarSelector((state) => [state.date], { calendar: result.current, isEqual }),
    );
    const first = selected.result.current;

    act(() => result.current.api.next());

    expect(selected.result.current).toBe(first);
    expect(isEqual).toHaveBeenCalled();
  });
});

describe('hooks inside a calendar', () => {
  it('expose the view, selection, interactions and settings', () => {
    const { result } = inCalendar(() => ({
      view: useEventCalendarView(),
      selection: useEventCalendarSelection(),
      interactions: useEventCalendarInteractions(),
      settings: useEventCalendarSettings(),
    }));

    act(() => result.current.view.setView('agenda'));
    act(() => result.current.selection.selectEvent('a'));
    act(() => result.current.interactions.setInteractions({ drag: false }));

    expect(result.current.view).toMatchObject({ view: 'agenda', availableViews: BASE_VIEWS });
    expect(result.current.selection.selection.eventKeys).toEqual(['a']);
    act(() => result.current.selection.select({ eventKeys: ['b'] }));
    expect(result.current.selection.selection.eventKeys).toEqual(['b']);
    act(() => result.current.selection.clearSelection());
    expect(result.current.selection.selection.eventKeys).toEqual([]);
    expect(result.current.interactions.interactions.drag).toBe(false);
    expect(result.current.settings.timeZone).toBe('UTC');
  });

  it('navigate, titling the current view', () => {
    const { result } = inCalendar(() => useEventCalendarNavigation());
    const first = result.current;
    expect(first.title).toBe('March 2026');
    expect(first.isToday).toBe(false);

    act(() => first.next());
    expect(result.current.title).toBe('April 2026');
    act(() => first.prev());
    act(() => first.today());
    expect(result.current.isToday).toBe(true);
    act(() => first.goTo(march18));
    expect(result.current.date).toEqual(march18);
    expect(result.current.visibleRange.start <= result.current.activeRange.start).toBe(true);
  });

  it('resolve view settings from the view config until the user chooses', () => {
    const effective = (props: EventCalendarProps = {}): boolean =>
      inCalendar(() => useEventCalendarViewSettings(), props).result.current.effective.offDays;

    expect(effective()).toBe(false);
    expect(effective({ offDays: false })).toBe(false);
    expect(effective({ offDays: { weekendDays: [5] } })).toBe(true);

    const { result } = inCalendar(() => useEventCalendarViewSettings(), {
      showWeekNumbers: true,
      nowIndicator: false,
    });
    expect(result.current.effective).toEqual({
      weekends: true,
      weekNumbers: true,
      nowIndicator: false,
      offDays: false,
    });
    act(() =>
      result.current.setViewSettings({
        weekends: false,
        weekNumbers: false,
        nowIndicator: true,
        offDays: true,
      }),
    );
    expect(result.current.effective).toEqual(result.current.viewSettings);
  });

  it('return the same occurrence list until the events change', () => {
    const { result } = inCalendar(() => ({
      api: useEventCalendar().api,
      occurrences: useEventCalendarOccurrences(),
      june: useEventCalendarOccurrences(range('2026-06-01', '2026-07-01')),
    }));
    const { occurrences, june } = result.current;

    act(() => result.current.api.selectEvent('a'));
    expect(result.current.occurrences).toBe(occurrences);
    expect(result.current.june).toBe(june);
    act(() => result.current.api.addEvent(offsite));
    expect(ids(result.current.occurrences)).toEqual(['2', '1']);
    const two = result.current.occurrences;
    act(() => result.current.api.updateEvent('1', { title: 'Sync' }));
    expect(result.current.occurrences).not.toBe(two);
  });

  it('follow one day, ignoring changes elsewhere', () => {
    const elsewhere: CalendarEvent = {
      ...standup,
      id: 'far',
      start: at('2026-03-05T09:00:00'),
      end: at('2026-03-05T10:00:00'),
    };
    const { result } = inCalendar(() => ({
      api: useEventCalendar().api,
      day: useEventCalendarDay(march18),
      empty: useEventCalendarDay(at('2026-03-10T00:00:00')),
      outside: useEventCalendarDay(at('2026-04-02T00:00:00')),
      before: useEventCalendarDay(at('2026-02-27T00:00:00')),
    }));
    const { day, empty } = result.current;
    expect(day.segments.timed).toHaveLength(1);
    expect([
      day.isOutside,
      result.current.outside.isOutside,
      result.current.before.isOutside,
    ]).toEqual([false, true, true]);

    act(() => result.current.api.selectEvent('a'));
    expect(result.current.day.segments).toBe(day.segments);
    act(() => result.current.api.addEvent(elsewhere));
    expect(result.current.empty.segments).toBe(empty.segments);
    act(() => result.current.api.addEvent(offsite));
    expect(result.current.day.segments.allDay).toHaveLength(1);
    const withBar = result.current.day.segments;
    act(() => result.current.api.updateEvent('1', { title: 'Sync' }));
    expect(result.current.day.segments).not.toBe(withBar);
  });

  it('follow one week row, matched by any day inside it', () => {
    const { result } = inCalendar(
      () => ({
        api: useEventCalendar().api,
        week: useEventCalendarWeek(march18),
        away: useEventCalendarWeek(at('2026-08-01T00:00:00')),
      }),
      { defaultEvents: [offsite] },
    );
    const { week, away } = result.current;
    expect(week.laneCount).toBe(1);
    expect(week.rowStart).toEqual(expect.any(Date));
    expect(away).toEqual({ bars: [], laneCount: 0, rowStart: null });

    act(() => result.current.api.selectEvent('a'));
    expect(result.current.week.bars).toBe(week.bars);
    act(() => result.current.api.addEvent(standup));
    act(() => result.current.api.addEvent({ ...offsite, id: '3' }));
    expect(result.current.week.laneCount).toBe(2);
    expect(result.current.away.bars).toEqual([]);
    const bars = result.current.week.bars;
    act(() => result.current.api.updateEvent('3', { title: 'Other' }));
    expect(result.current.week.bars).not.toBe(bars);
  });
});

describe('today tracking', () => {
  it('wakes each subscriber at the next zoned midnight until the last one leaves', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at('2026-03-18T23:59:00'));
    const first = inCalendar(() => useEventCalendarDay(march18));
    const second = inCalendar(() => useEventCalendarDay(at('2026-03-19T00:00:00')));
    expect(first.result.current.isToday).toBe(true);
    expect(second.result.current.isToday).toBe(false);

    act(() => vi.advanceTimersByTime(60_000));
    expect(first.result.current.isToday).toBe(false);
    expect(second.result.current.isToday).toBe(true);

    first.unmount();
    act(() => vi.advanceTimersByTime(86_400_000));
    expect(second.result.current.isToday).toBe(false);
    second.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
