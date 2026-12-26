import { createGantt } from '@repo/ui/components/gantt/create-gantt';
import {
  Gantt,
  resolveScheduleMode,
  resolveTimelineLines,
  useGantt,
  useGanttInteractions,
  useGanttNavigation,
  useGanttNodeSchedules,
  useGanttScale,
  useGanttSelection,
  useGanttSelector,
  useGanttSettings,
  useGanttState,
  useGanttViewConfig,
  type GanttApi,
  type GanttInstance,
  type GanttProps,
  type UseGanttStateOptions,
} from '@repo/ui/components/gantt/gantt';
import type {
  GanttDragState,
  GanttEvent,
  GanttRangeInfo,
  GanttResource,
  GanttSelection,
} from '@repo/ui/components/gantt/gantt-types';
import { act, render, renderHook, screen } from '@testing-library/react';
import { enUS } from 'date-fns/locale';
import { createRef, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-18T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

const day = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
const bar = (
  id: string,
  from: string,
  to: string,
  extra: Partial<GanttEvent> = {},
): GanttEvent => ({ id, title: id, start: day(from), end: day(to), ...extra });
const resources: GanttResource[] = [{ id: 'brief', title: 'Brief', scheduleMode: 'single' }];
const base: UseGanttStateOptions = {
  timeZone: 'UTC',
  defaultScale: 'month',
  defaultDate: day('2026-03-18'),
  defaultEvents: [bar('a', '2026-03-10', '2026-03-12'), bar('b', '2026-03-20', '2026-03-22')],
};

/** The headless engine on its own, re-rendered with new options on demand. */
const engine = (options: UseGanttStateOptions = {}) =>
  renderHook((props: UseGanttStateOptions) => useGanttState(props), {
    initialProps: { ...base, ...options },
  });

/** Runs `use` inside a mounted <Gantt> carrying the base options. */
const inside = <TResult,>(use: () => TResult, props: GanttProps = {}) =>
  renderHook(use, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <Gantt {...base} {...props}>
        {children}
      </Gantt>
    ),
  });

const ids = (instance: GanttInstance): string[] => instance.api.getEvents().map((item) => item.id);
const month = (instance: GanttInstance): number => instance.getState().date.getUTCMonth();

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('view config helpers', () => {
  it('resolves cardinality from the node, the view, then the default', () => {
    expect(resolveScheduleMode(resources.at(0), 'multiple')).toBe('single');
    expect(resolveScheduleMode(null, 'single')).toBe('single');
    expect(resolveScheduleMode(undefined, undefined)).toBe('multiple');
  });

  it('resolves gridlines from shorthands and objects', () => {
    expect(resolveTimelineLines('none')).toEqual({ vertical: null, horizontal: null });
    expect(resolveTimelineLines('vertical')).toEqual({ vertical: 'solid', horizontal: null });
    expect(resolveTimelineLines('both')).toEqual({ vertical: 'solid', horizontal: 'solid' });
    expect(resolveTimelineLines(undefined)).toEqual({ vertical: 'solid', horizontal: 'solid' });
    expect(resolveTimelineLines({ vertical: false, horizontal: 'dashed' })).toEqual({
      vertical: null,
      horizontal: 'dashed',
    });
    expect(resolveTimelineLines({ vertical: true })).toEqual({
      vertical: 'solid',
      horizontal: 'solid',
    });
  });
});

describe('gantt settings', () => {
  it('fills every default, and opens on today in the machine zone', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: day('2026-03-18') });

    const { result } = renderHook(() => useGanttState());

    expect(result.current.settings).toMatchObject({
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      weekStartsOn: 0,
      slotDuration: 30,
      snapDuration: 15,
      overlap: 'allow',
      resources: [],
    });
    expect(result.current.getState()).toMatchObject({
      scale: 'day',
      date: day('2026-03-18'),
      events: [],
      loading: false,
    });
  });

  it('takes the week start from the locale unless told otherwise', () => {
    const locale = {
      ...enUS,
      options: { weekStartsOn: 1 },
    } satisfies UseGanttStateOptions['locale'];

    expect(engine({ locale }).result.current.settings.weekStartsOn).toBe(1);
    expect(engine({ locale, weekStartsOn: 3 }).result.current.settings.weekStartsOn).toBe(3);
  });

  it('orders by priority unless a custom order is given', () => {
    const events = [
      bar('low', '2026-03-02', '2026-03-03'),
      bar('high', '2026-03-09', '2026-03-10', { priority: 2 }),
      bar('next', '2026-03-05', '2026-03-06'),
    ];
    const keys = (options: UseGanttStateOptions): string[] =>
      engine({ defaultEvents: events, ...options })
        .result.current.api.getOccurrences()
        .map((item) => item.eventId);

    expect(keys({})).toEqual(['high', 'low', 'next']);
    expect(keys({ getEventPriority: (item) => -(item.priority ?? 0) })).toEqual([
      'low',
      'next',
      'high',
    ]);
    expect(keys({ eventOrder: (a, b) => b.start.getTime() - a.start.getTime() })).toEqual([
      'high',
      'next',
      'low',
    ]);
  });
});

describe('gantt api', () => {
  it('navigates, clamped to the bounds', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: day('2030-01-01') });
    const onDateChange = vi.fn<(date: Date) => void>();
    const { result } = engine({
      rangeBounds: { min: day('2026-02-25'), max: day('2026-04-10') },
      onDateChange,
    });
    const { api } = result.current;

    act(() => api.next());
    expect(month(result.current)).toBe(3);
    act(() => api.next());
    expect(result.current.getState().date).toEqual(day('2026-04-10'));
    act(() => api.goTo(day('2020-01-01')));
    expect(result.current.getState().date).toEqual(day('2026-02-25'));
    act(() => api.today());
    expect(result.current.getState().date).toEqual(day('2026-04-10'));
    act(() => api.prev());
    expect(month(result.current)).toBe(2);
    // a value-equal date is not a change
    const calls = onDateChange.mock.calls.length;
    act(() => api.goTo(result.current.getState().date));
    expect(onDateChange).toHaveBeenCalledTimes(calls);
  });

  it('navigates freely with one-sided bounds', () => {
    const { result } = engine({ rangeBounds: {} });

    act(() => result.current.api.next());

    expect(month(result.current)).toBe(3);
  });

  it('changes scale once, and reports zoned helpers and ranges', () => {
    const onScaleChange = vi.fn();
    const { result } = engine({ onScaleChange });
    const { api } = result.current;

    act(() => api.setScale('month'));
    act(() => api.setScale('year'));

    expect(onScaleChange.mock.calls).toEqual([['year']]);
    expect(api.getVisibleRange().start.getTime()).toBe(day('2026-01-01').getTime());
    expect(api.getActiveRange().end.getTime()).toBe(day('2027-01-01').getTime());
    expect(api.toZoned(day('2026-03-18')).getTime()).toBe(day('2026-03-18').getTime());
  });

  it('edits events and ignores unknown ids', () => {
    const { result } = engine();
    const { api } = result.current;

    act(() => api.setEvents([bar('x', '2026-03-02', '2026-03-03')]));
    act(() => api.addEvent(bar('y', '2026-03-04', '2026-03-05')));
    act(() => api.updateEvent('missing', { title: 'never' }));
    act(() => api.updateEvent('y', { end: day('2026-03-06') }));
    act(() => api.removeEvent('x'));

    expect(ids(result.current)).toEqual(['y']);
    expect(api.getEvent('y')?.end).toEqual(day('2026-03-06'));
  });

  it.each([
    ['true', true],
    ['nothing', undefined],
  ])('commits a timing patch as proposed when the gate returns %s', (_name, verdict) => {
    const onEventUpdate = vi.fn(() => verdict);
    const { result } = engine({ onEventUpdate });

    act(() => result.current.api.updateEvent('a', { start: day('2026-03-09'), title: 'new' }));

    expect(result.current.api.getEvent('a')).toMatchObject({
      start: day('2026-03-09'),
      end: day('2026-03-12'),
      title: 'new',
    });
    expect(onEventUpdate).toHaveBeenCalledTimes(1);
  });

  it('lets the gate adjust the dates, part by part', () => {
    const { result } = engine({ onEventUpdate: () => ({ end: day('2026-03-15') }) });

    act(() => result.current.api.updateEvent('a', { allDay: true }));
    expect(result.current.api.getEvent('a')).toMatchObject({
      start: day('2026-03-10'),
      end: day('2026-03-15'),
      allDay: true,
    });
    act(() => result.current.api.updateEvent('a', { end: day('2026-03-11') }));
    expect(result.current.api.getEvent('a')?.end).toEqual(day('2026-03-15'));
  });

  it('takes every date the gate returns', () => {
    const adjusted = { start: day('2026-03-01'), end: day('2026-03-02'), allDay: true };
    const { result } = engine({ onEventUpdate: () => adjusted });

    act(() => result.current.api.updateEvent('a', { start: day('2026-03-11') }));

    expect(result.current.api.getEvent('a')).toMatchObject(adjusted);
  });

  it('skips the gate for a patch without timing', () => {
    const onEventUpdate = vi.fn(() => false);
    const { result } = engine({ onEventUpdate });

    act(() => result.current.api.updateEvent('a', { title: 'renamed' }));

    expect(onEventUpdate).not.toHaveBeenCalled();
    expect(result.current.api.getEvent('a')?.title).toBe('renamed');
  });

  it('moves a committed update to its new row', () => {
    const { result } = engine();
    const { internals } = result.current;
    const [item] = result.current.getState().events;
    if (!item) throw new Error('no event to move');

    const update = {
      event: item,
      occurrence: null,
      start: day('2026-03-02'),
      end: day('2026-03-03'),
      allDay: false,
      resourceId: 'brief',
      source: 'drag',
    } satisfies Parameters<typeof internals.applyProposedUpdate>[0];
    act(() => {
      internals.applyProposedUpdate(update);
    });

    expect(result.current.api.getEvent('a')?.resourceId).toBe('brief');
  });

  it('queries occurrences inside and beyond the visible range', () => {
    const { result } = engine({
      defaultEvents: [...(base.defaultEvents ?? []), bar('far', '2026-06-01', '2026-06-02')],
    });
    const { api } = result.current;
    const eventIds = (from: string, to: string, excludeEventId?: string): string[] =>
      api
        .findOverlapping({ start: day(from), end: day(to), excludeEventId })
        .map((item) => item.eventId);

    expect(api.getOccurrences()).toHaveLength(2);
    expect(eventIds('2026-03-11', '2026-03-21')).toEqual(['a', 'b']);
    expect(eventIds('2026-03-11', '2026-03-21', 'a')).toEqual(['b']);
    expect(eventIds('2026-03-11', '2026-07-01')).toEqual(['a', 'b', 'far']);
    expect(eventIds('2026-02-01', '2026-03-11')).toEqual(['a']);
  });

  it('selects events and slots, and clears them', () => {
    const onSelectionChange = vi.fn<(selection: GanttSelection) => void>();
    const { result } = engine({ onSelectionChange });
    const { api } = result.current;
    const keys = (): string[] => result.current.getState().selection.eventKeys;
    const slot = { start: day('2026-03-02'), end: day('2026-03-03'), allDay: true };

    act(() => api.selectEvent('a'));
    act(() => api.selectEvent('b', { additive: true }));
    expect(keys()).toEqual(['a', 'b']);
    act(() => api.selectEvent('a', { additive: true }));
    expect(keys()).toEqual(['b']);
    act(() => api.select({ slot }));
    act(() => api.select({ eventKeys: ['c'] }));
    expect(result.current.getState().selection).toEqual({ eventKeys: ['c'], slot });
    act(() => api.select({ slot: null }));
    act(() => api.clearSelection());

    expect(result.current.getState().selection).toEqual({ eventKeys: [], slot: null });
    expect(onSelectionChange).toHaveBeenCalledTimes(7);
  });

  it('merges interaction patches', () => {
    const onInteractionsChange = vi.fn();
    const { result } = engine({ onInteractionsChange, defaultInteractions: { resize: false } });

    act(() => result.current.api.setInteractions({ drag: false }));

    expect(onInteractionsChange).toHaveBeenCalledWith({
      drag: false,
      resize: false,
      selectSlot: true,
    });
  });
});

describe('gantt store', () => {
  it('notifies subscribers of gesture and viewport state until they leave', () => {
    const { result } = engine();
    const { internals, subscribe, getState } = result.current;
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);
    const [occurrence] = result.current.api.getOccurrences();
    if (!occurrence) throw new Error('no occurrence to drag');
    const drag: GanttDragState = {
      kind: 'move',
      occurrence,
      proposedStart: occurrence.start,
      proposedEnd: occurrence.end,
      proposedAllDay: false,
      valid: true,
    };

    act(() => internals.setDrag(drag));
    act(() =>
      internals.setSlotDraft({ start: drag.proposedStart, end: drag.proposedEnd, allDay: false }),
    );
    act(() => internals.setViewportCenter(day('2026-05-01')));
    act(() => internals.setViewportCenter(day('2026-05-01')));

    expect(listener).toHaveBeenCalledTimes(3);
    expect(getState()).toMatchObject({ drag, viewportCenter: day('2026-05-01') });
    unsubscribe();
    act(() => internals.setViewportCenter(null));
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('grows the range by whole periods, then slides the anchor at the cap', () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    const { result } = engine({ maxRangeWindow: 1, onDateChange });
    const { internals, api } = result.current;
    const span = (): number[] => {
      const { start, end } = api.getVisibleRange();
      return [start.getUTCMonth(), end.getUTCMonth()];
    };

    act(() => void internals.extendRange('before'));
    act(() => void internals.extendRange('after'));
    expect(span()).toEqual([1, 4]);
    expect(internals.didAnchorSlide()).toBe(false);

    act(() => void internals.extendRange('after'));
    expect(month(result.current)).toBe(3);
    expect(internals.didAnchorSlide()).toBe(true);
    act(() => void internals.extendRange('before'));
    expect(month(result.current)).toBe(2);
    expect(onDateChange).toHaveBeenCalledTimes(2);

    act(() => api.next());
    expect(span()).toEqual([3, 4]);
    expect(internals.didAnchorSlide()).toBe(false);
  });

  it('proposes a slide but waits for a controlled anchor', () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    const { result } = engine({ date: day('2026-03-18'), maxRangeWindow: 0, onDateChange });
    const { internals } = result.current;

    act(() => void internals.extendRange('after'));
    let grew = true;
    act(() => {
      grew = internals.extendRange('after');
    });

    expect(grew).toBe(false);
    expect(onDateChange.mock.lastCall?.at(0)?.getTime()).toBe(day('2026-04-18').getTime());
    expect(month(result.current)).toBe(2);
  });

  it('refuses to grow past a bound', () => {
    const { result } = engine({
      rangeBounds: { min: day('2026-03-01'), max: day('2026-04-01') },
    });

    expect(result.current.internals.extendRange('before')).toBe(false);
    expect(result.current.internals.extendRange('after')).toBe(false);
  });

  it('grows toward bounds that are still ahead', () => {
    const { result } = engine({
      rangeBounds: { min: day('2025-01-01'), max: day('2027-01-01') },
    });
    const grown: boolean[] = [];

    act(() => {
      grown.push(result.current.internals.extendRange('before'));
      grown.push(result.current.internals.extendRange('after'));
    });

    expect(grown).toEqual([true, true]);
  });

  it('reports each distinct range once', () => {
    const onRangeChange = vi.fn<(info: GanttRangeInfo) => void>();
    const { result, rerender } = engine({ onRangeChange });

    act(() => result.current.api.setInteractions({ drag: false }));
    expect(onRangeChange).toHaveBeenCalledTimes(1);
    rerender({ ...base, onRangeChange, timeZone: 'Asia/Tokyo' });

    expect(onRangeChange).toHaveBeenCalledTimes(2);
    expect(onRangeChange.mock.lastCall?.at(0)).toMatchObject({
      timeZone: 'Asia/Tokyo',
      scale: 'month',
    });
  });

  it('follows controlled state, keeping grown range across equal rerenders', () => {
    const controlled: UseGanttStateOptions = {
      ...base,
      date: day('2026-03-18'),
      scale: 'month',
      events: [],
      selection: { eventKeys: ['z'], slot: null },
      interactions: { drag: false },
      loading: true,
      onEventsChange: vi.fn(),
    };
    const { result, rerender } = engine(controlled);
    const version = result.current.internals.getSettingsVersion();

    expect(result.current.getState()).toMatchObject({
      selection: { eventKeys: ['z'] },
      interactions: { drag: false, resize: true },
      loading: true,
    });
    act(() => void result.current.internals.extendRange('after'));
    act(() => result.current.api.addEvent(bar('n', '2026-03-02', '2026-03-03')));
    expect(ids(result.current)).toEqual([]);

    rerender({ ...controlled, date: day('2026-03-18') });
    expect(result.current.api.getVisibleRange().end.getTime()).toBe(day('2026-05-01').getTime());

    rerender({
      ...controlled,
      date: day('2026-07-18'),
      events: [bar('m', '2026-07-02', '2026-07-03')],
    });
    expect(ids(result.current)).toEqual(['m']);
    expect(result.current.api.getVisibleRange().end.getTime()).toBe(day('2026-08-01').getTime());

    rerender({ ...controlled, scale: 'year', resources });
    expect(result.current.getState().scale).toBe('year');
    expect(result.current.internals.getSettingsVersion()).toBeGreaterThan(version);
  });
});

describe('gantt on the server', () => {
  it('reads no clock until hydrated, then opens on today', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: day('2026-03-18') });
    const onRangeChange = vi.fn();
    const Probe = (): ReactNode => {
      const { title, isToday } = useGanttNavigation();
      const pending = useGanttSelector((state) => state.datePending);
      return <p data-testid="probe">{`${title}|${String(isToday)}|${String(pending)}`}</p>;
    };
    const tree = (
      <Gantt timeZone="UTC" defaultScale="month" onRangeChange={onRangeChange}>
        <Probe />
      </Gantt>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(tree);
    document.body.append(container);

    expect(container).toHaveTextContent('|false|true');
    expect(onRangeChange).not.toHaveBeenCalled();
    await act(async () => {
      hydrateRoot(container, tree);
    });

    expect(container).toHaveTextContent('March 2026|true|false');
    expect(onRangeChange).toHaveBeenCalledTimes(1);
    container.remove();
  });
});

describe('gantt hooks', () => {
  it('require a Gantt ancestor', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(() => useGantt())).toThrow('useGantt must be used within <Gantt>');
    expect(() => renderHook(() => useGanttSelector((state) => state.scale))).toThrow(
      'useGanttSelector needs',
    );
  });

  it('subscribe to an explicit instance outside the tree', () => {
    const { result } = renderHook(() => {
      const calendar = useGanttState(base);
      return useGanttSelector((state) => state.scale, { calendar });
    });

    expect(result.current).toBe('month');
  });

  it('expose slices and their setters', () => {
    const { result } = inside(() => ({
      scale: useGanttScale(),
      selection: useGanttSelection(),
      interactions: useGanttInteractions(),
      settings: useGanttSettings(),
    }));

    act(() => result.current.scale.setScale('week'));
    act(() => result.current.selection.selectEvent('a'));
    act(() => result.current.interactions.setInteractions({ resize: false }));

    expect(result.current.scale.scale).toBe('week');
    expect(result.current.selection.selection.eventKeys).toEqual(['a']);
    expect(result.current.interactions.interactions.resize).toBe(false);
    expect(result.current.settings.timeZone).toBe('UTC');
  });

  it('navigate, titled by the viewport centre when the view reports one', () => {
    // outside the month on screen, so Today has somewhere to go
    vi.setSystemTime(day('2026-01-15'));
    const { result } = inside(() => ({ nav: useGanttNavigation(), gantt: useGantt() }));

    expect(result.current.nav.title).toBe('March 2026');
    expect(result.current.nav.isToday).toBe(false);
    act(() => result.current.gantt.internals.setViewportCenter(day('2026-05-10')));
    expect(result.current.nav.title).toBe('May 2026');
    act(() => result.current.nav.goTo(day('2026-07-01')));
    act(() => result.current.nav.next());
    act(() => result.current.nav.prev());
    expect(result.current.nav.title).toBe('July 2026');
    act(() => result.current.nav.today());
    expect(result.current.nav.isToday).toBe(true);
  });

  it('keep the same occurrence list until an instance really changes', () => {
    const kit = createGantt();
    const { result } = renderHook(
      () => ({ list: kit.useGanttOccurrences(), gantt: kit.useGantt() }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <kit.Gantt {...base}>{children}</kit.Gantt>
        ),
      },
    );
    const first = result.current.list;

    act(() => result.current.gantt.api.setInteractions({ drag: false }));
    expect(result.current.list).toBe(first);
    act(() => result.current.gantt.api.updateEvent('a', { title: 'renamed' }));
    expect(result.current.list.map((item) => item.event.title)).toEqual(['renamed', 'b']);
    act(() => result.current.gantt.api.updateEvent('a', { end: day('2026-03-13') }));
    expect(result.current.list.at(0)?.end).toEqual(day('2026-03-13'));
  });

  it('list one node’s schedules and their collisions', () => {
    const { result } = inside(
      () => ({ brief: useGanttNodeSchedules('brief'), gone: useGanttNodeSchedules('gone') }),
      {
        resources,
        defaultEvents: [
          bar('a', '2026-03-10', '2026-03-14', { resourceId: 'brief' }),
          bar('b', '2026-03-12', '2026-03-16', { resourceId: 'brief' }),
          bar('c', '2026-03-20', '2026-03-22', { resourceId: 'brief' }),
        ],
      },
    );

    expect(result.current.brief.schedules).toHaveLength(3);
    expect(result.current.brief.scheduleMode).toBe('single');
    expect(result.current.brief.conflicts.map((pair) => pair.map((item) => item.eventId))).toEqual([
      ['a', 'b'],
    ]);
    expect(result.current.gone).toMatchObject({ node: null, schedules: [], conflicts: [] });
  });
});

describe('<Gantt>', () => {
  it('routes view props to the view config and the rest to the element', () => {
    const Probe = (): ReactNode => {
      const config = useGanttViewConfig();
      return <p>{`${config.barLabel}|${config.rowAlign}|${String(config.zoomControl)}`}</p>;
    };
    const chart = (barLabel: 'auto' | 'outside' | undefined) => (
      <Gantt {...base} barLabel={barLabel} data-testid="root" className="text-sm">
        <Probe />
      </Gantt>
    );
    const { rerender } = render(chart('auto'));

    expect(screen.getByTestId('root')).toHaveClass('text-sm');
    expect(screen.getByText('auto|start|true')).toBeInTheDocument();
    rerender(chart('auto'));
    rerender(chart('outside'));
    expect(screen.getByText('outside|start|true')).toBeInTheDocument();
    rerender(chart(undefined));
    expect(screen.getByText('inside|start|true')).toBeInTheDocument();
  });

  it('notices a view prop appearing', () => {
    const Probe = (): ReactNode => <p>{useGanttViewConfig().columnsMenu}</p>;
    const { rerender } = render(
      <Gantt {...base}>
        <Probe />
      </Gantt>,
    );

    rerender(
      <Gantt {...base} columnsMenu="menu">
        <Probe />
      </Gantt>,
    );

    expect(screen.getByText('menu')).toBeInTheDocument();
  });

  it('adopts a hoisted instance and warns once about ignored options', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const calendar = engine().result.current;
    const apiRef = createRef<GanttApi>();
    const Probe = (): ReactNode => (
      <p>{useGantt().subscribe === calendar.subscribe ? 'adopted' : 'own'}</p>
    );
    const chart = (props: GanttProps) => (
      <Gantt calendar={calendar} apiRef={apiRef} {...props}>
        <Probe />
      </Gantt>
    );

    vi.stubEnv('NODE_ENV', 'production');
    const { rerender } = render(chart({ scale: 'year' }));
    expect(warn).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
    rerender(chart({}));
    rerender(chart({ scale: 'week' }));
    rerender(chart({ scale: 'day' }));

    expect(screen.getByText('adopted')).toBeInTheDocument();
    expect(apiRef.current).toBe(calendar.api);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('option props are ignored'));
    warn.mockRestore();
  });
});
