import {
  Gantt,
  useGantt,
  useGanttSelector,
  useGanttViewConfig,
  type GanttViewModel,
  type GanttProps,
} from '@repo/ui/components/gantt/gantt';
import {
  cancelActiveGanttGestures,
  markGestureEnd,
  useGanttGestures,
  useGanttGestureTeardown,
  wasRecentDrag,
} from '@repo/ui/components/gantt/gantt-dnd';
import type {
  GanttEvent,
  GanttOccurrence,
  GanttProposedUpdate,
  GanttSegment,
} from '@repo/ui/components/gantt/gantt-types';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-18T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

// The gestures read geometry and nothing else, so the test builds the DOM they look for and gives
// each element a rectangle: a 1000px track, two rows that take drops and one that does not.

const at = (iso: string) => new Date(iso.includes('T') ? `${iso}Z` : `${iso}T00:00:00Z`);

function rect(left: number, top: number, width: number, height: number): DOMRect {
  const box = {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
  return { ...box, toJSON: () => box };
}

const place = (box: DOMRect) => (element: HTMLElement | null) => {
  if (element) element.getBoundingClientRect = () => box;
};

interface Track {
  from: string;
  to: string;
  snap?: number;
  rtl?: boolean;
}

/** Ten days over 1000px: 100px is one day, and day snapping is on. */
const DAYS: Track = { from: '2026-03-01', to: '2026-03-11', snap: 1440 };
/** Ten hours over 1000px: 100px is one hour, snapping to the hour. */
const HOURS: Track = { from: '2026-03-02T00:00:00', to: '2026-03-02T10:00:00', snap: 60 };

interface HarnessProps {
  track: Track | null;
  rows: boolean;
  pane: boolean;
  outsideRoot: boolean;
  bareHandles: boolean;
  customDom: boolean;
  orphan?: Partial<GanttEvent>;
}

function segmentOf(occurrence: GanttOccurrence<object>): GanttSegment<object> {
  return {
    occurrence,
    day: occurrence.start,
    isStart: true,
    isEnd: true,
    continuesBefore: false,
    continuesAfter: false,
  };
}

const seen: { instance: GanttViewModel | null } = { instance: null };

function Harness({ track, rows, pane, outsideRoot, bareHandles, customDom }: HarnessProps) {
  const instance = useGantt();
  useEffect(() => {
    seen.instance = instance;
  });
  useGanttViewConfig();
  const gestures = useGanttGestures();
  useGanttSelector((state) => state.events);
  const segments = instance.api.getOccurrences().map(segmentOf);

  const view = (
    <div data-slot="gantt-view">
      {customDom && (
        <>
          <div
            data-slot="gantt-drag-overlay"
            data-custom=""
            data-testid="custom-move"
            style={{ visibility: 'hidden' }}
          />
          <div
            data-slot="gantt-resize-indicator"
            data-custom=""
            data-testid="custom-resize"
            style={{ visibility: 'hidden' }}
          />
        </>
      )}
      <div {...(pane ? { 'data-slot': 'gantt-timeline-pane' } : {})}>
        <div
          data-slot="scroll-area-viewport"
          data-testid="viewport"
          ref={place(rect(0, 0, 1000, 120))}
        >
          {track && (
            <div
              data-gantt-axis=""
              data-testid="axis"
              data-gantt-range-start={at(track.from).getTime()}
              data-gantt-range-end={at(track.to).getTime()}
              data-gantt-snap={track.snap}
              style={{ direction: track.rtl ? 'rtl' : 'ltr' }}
              ref={place(rect(0, 0, 1000, 20))}
            />
          )}
          {rows && (
            <>
              <div
                data-gantt-row=""
                data-gantt-resource="design"
                ref={place(rect(0, 20, 1000, 40))}
              />
              <div
                data-gantt-row=""
                data-gantt-resource="parent"
                data-gantt-row-static="true"
                ref={place(rect(0, 60, 1000, 40))}
              />
              <div
                data-gantt-row=""
                data-gantt-resource="build"
                ref={place(rect(0, 100, 1000, 40))}
              />
              <div data-gantt-row="" ref={place(rect(0, 300, 1000, 40))} />
            </>
          )}
        </div>
      </div>
      <div
        data-testid="track"
        onPointerDown={(e) => gestures.beginCreate(e)}
        ref={place(rect(0, 20, 1000, 40))}
      />
      {segments.map((segment) => (
        <div key={segment.occurrence.key}>
          <div
            {...(bareHandles ? {} : { 'data-slot': 'gantt-bar' })}
            data-testid={`bar-${segment.occurrence.eventId}`}
            onPointerDown={(e) => gestures.beginMove(e, segment)}
            ref={place(rect(100, 25, 200, 30))}
          >
            <span
              data-testid={`start-${segment.occurrence.eventId}`}
              onPointerDown={(e) => gestures.beginResize(e, segment, 'start')}
            />
            <span
              data-testid={`end-${segment.occurrence.eventId}`}
              onPointerDown={(e) => gestures.beginResize(e, segment, 'end')}
            />
          </div>
          <output data-testid={`can-${segment.occurrence.eventId}`}>
            {`${String(gestures.canDrag(segment))} ${String(gestures.canResize(segment))}`}
          </output>
        </div>
      ))}
    </div>
  );

  // Portalled out of the <Gantt> element, a gesture finds no root to copy typography from.
  return outsideRoot ? createPortal(view, document.body) : view;
}

const task = (over: Partial<GanttEvent> = {}): GanttEvent => ({
  id: '1',
  title: 'Draft',
  resourceId: 'design',
  start: at('2026-03-02'),
  end: at('2026-03-05'),
  ...over,
});

interface Options extends Partial<GanttProps> {
  track?: Track | null;
  rows?: boolean;
  pane?: boolean;
  outsideRoot?: boolean;
  bareHandles?: boolean;
  customDom?: boolean;
}

function setup({
  track = DAYS,
  rows = true,
  pane = true,
  outsideRoot = false,
  bareHandles = false,
  customDom = false,
  ...props
}: Options = {}) {
  const onEventUpdate = vi.fn<(update: GanttProposedUpdate) => void>();
  const view = render(
    <Gantt
      timeZone="UTC"
      defaultDate={at('2026-03-05')}
      defaultScale="month"
      defaultEvents={[task()]}
      onEventUpdate={onEventUpdate}
      i18n={{
        labels: { durationDays: (days) => `${days}d` },
        functions: { formatEventTime: (start, end) => `${iso(start)}/${iso(end)}` },
      }}
      resources={[
        { id: 'design', title: 'Design' },
        { id: 'build', title: 'Build' },
      ]}
      {...props}
    >
      <Harness
        track={track}
        rows={rows}
        pane={pane}
        outsideRoot={outsideRoot}
        bareHandles={bareHandles}
        customDom={customDom}
      />
    </Gantt>,
  );
  return { ...view, onEventUpdate };
}

const iso = (date: Date) => new Date(date.getTime()).toISOString().slice(0, 16);

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected a value');
  return value;
}

const gantt = () => must(seen.instance);
const state = () => gantt().getState();

interface Point {
  x?: number;
  y?: number;
  id?: number;
  touch?: boolean;
  button?: number;
}

const init = ({ x = 0, y = 40, id = 1, touch = false, button = 0 }: Point) => ({
  clientX: x,
  clientY: y,
  pointerId: id,
  pointerType: touch ? 'touch' : 'mouse',
  button,
});

const down = (testId: string, point: Point = {}) =>
  fireEvent.pointerDown(screen.getByTestId(testId), init(point));
const move = (point: Point) => act(() => void fireEvent.pointerMove(window, init(point)));
const up = (point: Point = {}) => act(() => void fireEvent.pointerUp(window, init(point)));

/** Press on `testId` at x=150, travel to `to`, release there. */
function drag(testId: string, to: number, point: Point = {}) {
  down(testId, { x: 150, ...point });
  move({ x: to, ...point });
  up({ x: to, ...point });
}

const committed = (spy: ReturnType<typeof setup>['onEventUpdate']) => {
  const update = must(spy.mock.lastCall?.at(0));
  return [iso(update.start), iso(update.end), update.source];
};

const overlay = () => document.querySelector<HTMLElement>('body > [data-slot=gantt-drag-overlay]');
const indicator = () =>
  document.querySelector<HTMLElement>('body > [data-slot=gantt-resize-indicator]');
const announcer = (container: HTMLElement) =>
  must(container.querySelector('[data-slot=gantt-announcer]'));

afterEach(() => {
  act(() => cancelActiveGanttGestures());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('moving a bar', () => {
  it('stays a click below the activation distance', () => {
    const { onEventUpdate } = setup();

    drag('bar-1', 153);

    expect(overlay()).toBeNull();
    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it('honours a custom activation distance', () => {
    setup({ activation: { moveDistancePx: 50 } });

    down('bar-1', { x: 150 });
    move({ x: 190 });
    expect(state().drag).toBeNull();
    move({ x: 250 });

    expect(state().drag?.kind).toBe('move');
  });

  it('carries a clone under the pointer and commits the new dates on release', () => {
    const { container, onEventUpdate } = setup();

    down('bar-1', { x: 150 });
    move({ x: 350 });

    const clone = must(overlay());
    expect(clone).toHaveTextContent('Draft');
    // grabbed 50px into the bar, which sits at top 25
    expect(clone.style.transform).toBe('translate3d(300px, 25px, 0px)');
    expect(document.body).toHaveClass('gantt-dragging');
    expect(document.body.style.cursor).toBe('grabbing');
    expect(state().drag).toMatchObject({ kind: 'move', valid: true, proposedResourceId: 'design' });

    up({ x: 350 });

    expect(committed(onEventUpdate)).toEqual(['2026-03-04T00:00', '2026-03-07T00:00', 'drag']);
    expect(announcer(container)).toHaveTextContent('Draft, 2026-03-04T00:00/2026-03-07T00:00');
    expect(overlay()).toBeNull();
    expect(document.body).not.toHaveClass('gantt-dragging');
    expect(document.body.style.cursor).toBe('');
    expect(state().drag).toBeNull();
  });

  it('commits nothing when the bar is dropped where it started', () => {
    const { onEventUpdate } = setup();

    down('bar-1', { x: 150 });
    move({ x: 350 });
    move({ x: 152 });
    up({ x: 152 });

    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it('announces nothing when the consumer rejects the drop', () => {
    const { container } = setup({ onEventUpdate: () => false });

    drag('bar-1', 350);

    expect(announcer(container)).toBeEmptyDOMElement();
    expect(gantt().api.getEvent('1')?.start).toEqual(at('2026-03-02'));
  });

  it('mirrors the axis in a right-to-left layout', () => {
    const { onEventUpdate } = setup({ track: { ...DAYS, rtl: true } });

    drag('bar-1', 350);

    expect(committed(onEventUpdate)).toEqual(['2026-02-28T00:00', '2026-03-03T00:00', 'drag']);
  });

  it('keeps the duration of a timed bar, snapping to the hour', () => {
    const { onEventUpdate } = setup({
      track: HOURS,
      defaultEvents: [task({ start: at('2026-03-02T01:00:00'), end: at('2026-03-02T02:30:00') })],
    });

    drag('bar-1', 368);

    expect(committed(onEventUpdate)).toEqual(['2026-03-02T03:00', '2026-03-02T04:30', 'drag']);
  });

  it('snaps to quarter hours when the track names no snap', () => {
    const { onEventUpdate } = setup({
      track: { from: HOURS.from, to: HOURS.to },
      defaultEvents: [task({ start: at('2026-03-02T01:00:00'), end: at('2026-03-02T02:00:00') })],
    });

    drag('bar-1', 176);

    expect(committed(onEventUpdate)).toEqual(['2026-03-02T01:15', '2026-03-02T02:15', 'drag']);
  });

  it('keeps a day-aligned bar on midnight across a daylight saving change', () => {
    const { onEventUpdate } = setup({
      timeZone: 'Europe/London',
      track: { from: '2026-03-25', to: '2026-04-03T23:00:00', snap: 1440 },
      defaultDate: at('2026-03-27'),
      defaultEvents: [task({ start: at('2026-03-26'), end: at('2026-03-28') })],
    });

    drag('bar-1', 350);

    // London is UTC+1 from 29 March, so midnight is 23:00 UTC
    expect(committed(onEventUpdate)).toEqual(['2026-03-28T00:00', '2026-03-29T23:00', 'drag']);
  });

  it('keeps the exact length of a bar that is not day-aligned on a day grid', () => {
    const { onEventUpdate } = setup({
      defaultEvents: [task({ start: at('2026-03-02T06:00:00'), end: at('2026-03-03') })],
    });

    drag('bar-1', 350);

    expect(committed(onEventUpdate)).toEqual(['2026-03-04T00:00', '2026-03-04T18:00', 'drag']);
  });

  it('moves a whole-day bar by calendar days even when its instants are off midnight', () => {
    const { onEventUpdate } = setup({
      defaultEvents: [
        task({ allDay: true, start: at('2026-03-02T12:00:00'), end: at('2026-03-02T18:00:00') }),
      ],
    });

    drag('bar-1', 350);

    // at least one day long
    expect(committed(onEventUpdate)).toEqual(['2026-03-05T00:00', '2026-03-06T00:00', 'drag']);
  });

  it('drags a milestone as a diamond and keeps it an instant', () => {
    const { onEventUpdate } = setup({
      defaultEvents: [task({ end: at('2026-03-02'), color: 'rgb(1, 2, 3)' })],
    });

    down('bar-1', { x: 150 });
    move({ x: 350 });
    expect(must(overlay()?.querySelector('span'))).toHaveClass('rotate-45');
    up({ x: 350 });

    expect(committed(onEventUpdate)).toEqual(['2026-03-04T00:00', '2026-03-04T00:00', 'drag']);
  });

  it('copies the chart typography onto the clone', () => {
    setup({ render: <div style={{ fontSize: '19px' }} /> });

    down('bar-1', { x: 150 });
    move({ x: 350 });

    expect(must(overlay()).style.fontSize).toBe('19px');
  });

  it('works for a view outside the chart element, with nothing to copy or announce', () => {
    const { container, onEventUpdate } = setup({ outsideRoot: true });

    down('bar-1', { x: 150 });
    move({ x: 350 });
    expect(must(overlay()).style.fontSize).toBe('');
    up({ x: 350 });

    expect(onEventUpdate).toHaveBeenCalledTimes(1);
    expect(announcer(container)).toBeEmptyDOMElement();
  });

  it('draws no clone for a bar with no measurable width', () => {
    setup();
    screen.getByTestId('bar-1').getBoundingClientRect = () => rect(0, 0, 0, 0);

    down('bar-1', { x: 150 });
    move({ x: 350 });

    expect(overlay()).toBeNull();
    expect(state().drag?.kind).toBe('move');
  });

  it('proposes nothing when the view has no time axis', () => {
    const { onEventUpdate } = setup({ track: null });

    drag('bar-1', 350);

    expect(state().drag).toBeNull();
    expect(onEventUpdate).not.toHaveBeenCalled();
    expect(document.body).not.toHaveClass('gantt-dragging');
  });

  it.each([
    [2, 'translate3d(300.5px, 25px, 0px)'],
    [0, 'translate3d(300px, 25px, 0px)'],
  ])('lands the clone on whole device pixels at a ratio of %s', (ratio, transform) => {
    const original = window.devicePixelRatio;
    window.devicePixelRatio = ratio;
    setup();

    down('bar-1', { x: 150 });
    move({ x: 350.4 });

    expect(must(overlay()).style.transform).toBe(transform);
    window.devicePixelRatio = original;
  });

  it('proposes nothing when the bar is not inside a gantt view', () => {
    const { onEventUpdate } = setup();
    screen.getByTestId('bar-1').closest('[data-slot=gantt-view]')?.removeAttribute('data-slot');

    drag('bar-1', 350);

    expect(state().drag).toBeNull();
    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it('captures the pointer for the length of the gesture', () => {
    setup();
    const bar = screen.getByTestId('bar-1');
    const capture = vi.fn();
    const release = vi.fn();
    bar.setPointerCapture = capture;
    bar.releasePointerCapture = release;

    drag('bar-1', 350, { id: 7 });

    expect(capture).toHaveBeenCalledWith(7);
    expect(release).toHaveBeenCalledWith(7);
  });

  it('ignores every other pointer', () => {
    const { onEventUpdate } = setup();

    down('bar-1', { x: 150 });
    move({ x: 350, id: 2 });
    expect(state().drag).toBeNull();
    move({ x: 350 });
    up({ x: 350, id: 2 });
    act(() => void fireEvent.pointerCancel(window, init({ id: 2 })));

    expect(state().drag?.kind).toBe('move');
    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it.each([
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['a lost window focus', () => fireEvent.blur(window)],
    ['a cancelled pointer', () => fireEvent.pointerCancel(window, init({}))],
  ])('reverts on %s', (_name, abort) => {
    const { onEventUpdate } = setup();

    down('bar-1', { x: 150 });
    move({ x: 350 });
    act(() => void abort());
    up({ x: 350 });

    expect(state().drag).toBeNull();
    expect(overlay()).toBeNull();
    expect(onEventUpdate).not.toHaveBeenCalled();
    expect(wasRecentDrag()).toBe(true);
  });

  it('carries on through other keys', () => {
    setup();

    down('bar-1', { x: 150 });
    move({ x: 350 });
    act(() => void fireEvent.keyDown(window, { key: 'Enter' }));

    expect(state().drag?.kind).toBe('move');
  });

  it('leaves state alone when cancelled before it started', () => {
    vi.spyOn(performance, 'now').mockReturnValue(1_000_000);
    setup();
    const listener = vi.fn();
    gantt().subscribe(listener);

    down('bar-1', { x: 150 });
    act(() => cancelActiveGanttGestures());
    move({ x: 350 });

    expect(listener).not.toHaveBeenCalled();
    expect(wasRecentDrag()).toBe(false);
  });

  it('cancels each gesture once, even when a listener cancels again mid-teardown', () => {
    setup({
      defaultEvents: [
        task(),
        task({ id: '2', title: 'Ship', start: at('2026-03-06'), end: at('2026-03-07') }),
      ],
    });
    down('bar-1', { x: 150 });
    move({ x: 350 });
    down('bar-2', { x: 150, id: 2 });
    move({ x: 350, id: 2 });
    let reentered = false;
    gantt().subscribe(() => {
      if (reentered) return;
      reentered = true;
      cancelActiveGanttGestures();
    });

    act(() => cancelActiveGanttGestures());

    expect(reentered).toBe(true);
    expect(state().drag).toBeNull();
    expect(document.querySelectorAll('[data-slot=gantt-drag-overlay]')).toHaveLength(0);
  });

  it.each([
    ['a secondary button', {}, { button: 2 }],
    ['dragging is switched off', { interactions: { drag: false } }, {}],
    ['the event is read-only', { defaultEvents: [task({ readOnly: true })] }, {}],
    ['the event is not draggable', { defaultEvents: [task({ draggable: false })] }, {}],
  ])('does not start when %s', (_name, options, point) => {
    setup(options);

    down('bar-1', { x: 150, ...point });
    move({ x: 350 });

    expect(state().drag).toBeNull();
  });
});

describe('resizing a bar', () => {
  it('shows the live range and length, then commits the new end', () => {
    const { onEventUpdate } = setup({ defaultEvents: [task({ color: 'rgb(1, 2, 3)' })] });

    down('end-1', { x: 400 });
    const chip = must(indicator());
    expect(chip).toHaveTextContent('2026-03-02T00:00/2026-03-05T00:00');
    expect(chip).toHaveTextContent('3d');
    expect(chip.style.transform).toBe('translate3d(400px, 25px, 0px)');

    move({ x: 600 });
    expect(chip).toHaveTextContent('2026-03-02T00:00/2026-03-07T00:00');
    expect(chip).toHaveTextContent('5d');
    expect(document.body.style.cursor).toBe('ew-resize');
    expect(must(chip.querySelector<HTMLElement>('.h-full')).style.background).toBe('rgb(1, 2, 3)');
    up({ x: 600 });

    expect(committed(onEventUpdate)).toEqual([
      '2026-03-02T00:00',
      '2026-03-07T00:00',
      'resize-end',
    ]);
    expect(indicator()).toBeNull();
  });

  it('keeps the indicator on the track when the pointer leaves it', () => {
    setup();

    down('end-1', { x: 400 });
    move({ x: 5000 });

    expect(must(indicator()).style.transform).toBe('translate3d(1000px, 25px, 0px)');
    expect(iso(must(state().drag).proposedEnd)).toBe('2026-03-11T00:00');
  });

  it.each([
    ['end-1', 0, DAYS, task(), ['2026-03-02T00:00', '2026-03-03T00:00', 'resize-end']],
    ['start-1', 900, DAYS, task(), ['2026-03-04T00:00', '2026-03-05T00:00', 'resize-start']],
    [
      'start-1',
      900,
      DAYS,
      task({ end: at('2026-03-04T12:00:00') }),
      ['2026-03-04T00:00', '2026-03-04T12:00', 'resize-start'],
    ],
    ['start-1', 0, DAYS, task(), ['2026-03-01T00:00', '2026-03-05T00:00', 'resize-start']],
  ])(
    'never shrinks past one day or leaves the range (%s to %i)',
    (handle, x, track, event, expected) => {
      const { onEventUpdate } = setup({ track, defaultEvents: [event] });

      drag(handle, x);

      expect(committed(onEventUpdate)).toEqual(expected);
    },
  );

  it.each([
    ['end-1', 0, ['2026-03-02T02:00', '2026-03-02T03:00', 'resize-end']],
    ['start-1', 900, ['2026-03-02T03:00', '2026-03-02T04:00', 'resize-start']],
  ])('never shrinks past one snap step on an hour grid (%s)', (handle, x, expected) => {
    const { onEventUpdate } = setup({
      track: HOURS,
      defaultEvents: [task({ start: at('2026-03-02T02:00:00'), end: at('2026-03-02T04:00:00') })],
    });

    drag(handle, x);

    expect(committed(onEventUpdate)).toEqual(expected);
  });

  it('drops the day count for a range shorter than a day, and restores it', () => {
    setup({
      track: { from: '2026-03-01', to: '2026-03-03', snap: 60 },
      defaultEvents: [task({ end: at('2026-03-02T02:00:00') })],
    });

    down('end-1', { x: 500 });
    const parts = () =>
      [...must(indicator()).querySelectorAll<HTMLElement>('span:not(.absolute)')].slice(1);
    expect(parts().map((part) => part.style.display)).toEqual(['none', 'none']);
    move({ x: 1000 });

    expect(parts().map((part) => part.style.display)).toEqual(['', '']);
    expect(must(indicator())).toHaveTextContent('1d');
  });

  it('positions against the handle when no bar element wraps it', () => {
    setup({ bareHandles: true });
    screen.getByTestId('end-1').getBoundingClientRect = () => rect(300, 77, 8, 30);

    down('end-1', { x: 400 });

    expect(must(indicator()).style.transform).toBe('translate3d(400px, 77px, 0px)');
  });

  it.each([
    ['a secondary button', {}, { button: 2 }],
    ['resizing is switched off', { interactions: { resize: false } }, {}],
    ['the event is read-only', { defaultEvents: [task({ readOnly: true })] }, {}],
    ['the event is not resizable', { defaultEvents: [task({ resizable: false })] }, {}],
    ['the bar is a milestone', { defaultEvents: [task({ end: at('2026-03-02') })] }, {}],
  ])('does not start when %s', (_name, options, point) => {
    setup({ interactions: { drag: false }, ...options });

    down('end-1', { x: 400, ...point });
    down('start-1', { x: 100, ...point });

    expect(indicator()).toBeNull();
  });

  it('reports what a bar may do', () => {
    setup({ defaultEvents: [task({ resizable: false })] });

    expect(screen.getByTestId('can-1')).toHaveTextContent('true false');
  });
});

describe('drop rules', () => {
  const neighbours = [
    task({ id: '1', start: at('2026-03-04'), end: at('2026-03-05') }),
    task({ id: '2', title: 'Before', start: at('2026-03-01'), end: at('2026-03-03') }),
    task({ id: '3', title: 'After', start: at('2026-03-07'), end: at('2026-03-09') }),
    task({
      id: '4',
      title: 'Elsewhere',
      resourceId: 'build',
      start: at('2026-03-05'),
      end: at('2026-03-07'),
    }),
  ];

  it.each([
    ['bar-1', 850, ['2026-03-06T00:00', '2026-03-07T00:00', 'drag']],
    ['bar-1', -400, ['2026-03-03T00:00', '2026-03-04T00:00', 'drag']],
    ['end-1', 900, ['2026-03-04T00:00', '2026-03-07T00:00', 'resize-end']],
    ['start-1', 0, ['2026-03-03T00:00', '2026-03-05T00:00', 'resize-start']],
  ])('clamps %s at the neighbour in the same row', (handle, x, expected) => {
    const { onEventUpdate } = setup({ overlap: 'clamp', defaultEvents: neighbours });

    drag(handle, x);

    expect(committed(onEventUpdate)).toEqual(expected);
  });

  it('stops at each neighbour in turn as the pointer swings between them', () => {
    setup({
      overlap: 'clamp',
      defaultEvents: [
        task({ start: at('2026-03-04'), end: at('2026-03-05') }),
        task({ id: '2', start: at('2026-03-01'), end: at('2026-03-04') }),
        task({ id: '3', start: at('2026-03-07'), end: at('2026-03-09') }),
      ],
    });
    const proposed = () => [
      iso(must(state().drag).proposedStart),
      iso(must(state().drag).proposedEnd),
    ];

    down('bar-1', { x: 150 });
    move({ x: 850 });
    expect(proposed()).toEqual(['2026-03-06T00:00', '2026-03-07T00:00']);
    move({ x: -400 });

    expect(proposed()).toEqual(['2026-03-04T00:00', '2026-03-05T00:00']);
  });

  it('parks a bar that a move would make wider than its gap at the earlier edge', () => {
    // a six-hour all-day bar moves as one whole day, which no longer fits between its neighbours
    const { onEventUpdate } = setup({
      overlap: 'clamp',
      defaultEvents: [
        task({ allDay: true, start: at('2026-03-04T12:00:00'), end: at('2026-03-04T18:00:00') }),
        task({ id: '2', start: at('2026-03-04T06:00:00'), end: at('2026-03-04T12:00:00') }),
        task({ id: '3', start: at('2026-03-04T18:00:00'), end: at('2026-03-05') }),
      ],
    });

    drag('bar-1', 350);

    expect(committed(onEventUpdate)).toEqual(['2026-03-04T12:00', '2026-03-05T12:00', 'drag']);
  });

  it.each([
    ['nothing else shares the row', [task()]],
    ['the only neighbour already overlaps', [task(), task({ id: '2' })]],
    [
      'the event has no row',
      [task({ resourceId: undefined }), task({ id: '2', resourceId: undefined })],
    ],
  ])('does not clamp when %s', (_name, events) => {
    const { onEventUpdate } = setup({ overlap: 'clamp', defaultEvents: events });

    drag('bar-1', 450);

    expect(committed(onEventUpdate)).toEqual(['2026-03-05T00:00', '2026-03-08T00:00', 'drag']);
  });

  it.each([
    ['the overlap policy', { overlap: 'reject' } satisfies Partial<GanttProps>],
    [
      'a single-track row',
      {
        resources: [{ id: 'design', title: 'Design', scheduleMode: 'single' }],
      } satisfies Partial<GanttProps>,
    ],
  ])('refuses an overlap under %s', (_name, options) => {
    const { onEventUpdate } = setup({ ...options, defaultEvents: neighbours });

    down('bar-1', { x: 150 });
    move({ x: 450 });
    expect(state().drag?.valid).toBe(false);
    expect(document.body.style.cursor).toBe('not-allowed');
    up({ x: 450 });

    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it('marks a vetoed resize but leaves the commit to onEventUpdate', () => {
    const canDropEvent = vi.fn(() => false);
    const { onEventUpdate } = setup({ canDropEvent });

    down('end-1', { x: 400 });
    move({ x: 600 });
    expect(must(indicator()?.querySelector<HTMLElement>('.h-full')).style.background).toBe(
      'var(--color-destructive)',
    );
    up({ x: 600 });

    expect(canDropEvent).toHaveBeenCalledWith(expect.objectContaining({ source: 'resize-end' }));
    expect(onEventUpdate).toHaveBeenCalledTimes(1);
  });

  it('reverts a vetoed drop when the veto is enforced', () => {
    const { onEventUpdate } = setup({ canDropEvent: () => false, enforceCanDrop: true });

    drag('bar-1', 350);

    expect(onEventUpdate).not.toHaveBeenCalled();
    expect(state().drag).toBeNull();
  });
});

describe('dragging out a new slot', () => {
  const slot = () => {
    const draft = must(state().slotDraft);
    return [iso(draft.start), iso(draft.end), draft.resourceId];
  };

  it('drafts while dragging and selects the slot on release', () => {
    const onSelectSlot = vi.fn();
    const { onEventUpdate } = setup({ onSelectSlot });

    down('track', { x: 610 });
    move({ x: 390 });
    expect(slot()).toEqual(['2026-03-05T00:00', '2026-03-07T00:00', 'design']);
    up({ x: 390 });

    expect(state().slotDraft).toBeNull();
    expect(state().selection.slot).toEqual({
      start: at('2026-03-05'),
      end: at('2026-03-07'),
      allDay: false,
    });
    expect(onSelectSlot).toHaveBeenCalledTimes(1);
    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it('takes at least one slot length', () => {
    setup({ track: HOURS, slotDuration: 120 });

    down('track', { x: 100 });
    move({ x: 110 });

    expect(slot()).toEqual(['2026-03-02T01:00', '2026-03-02T03:00', 'design']);
  });

  it.each([
    ['inside a row', 120, 'build'],
    ['between rows, nearer the lower', 90, 'build'],
    ['between rows, nearer the upper', 65, 'design'],
    ['over a row that names no resource', 320, ''],
  ])('picks the row when pressed %s', (_name, y, resource) => {
    setup();

    down('track', { x: 100, y });
    move({ x: 300, y });

    expect(slot().at(2)).toBe(resource);
  });

  it('has no resource when there are no rows', () => {
    setup({ rows: false });

    down('track', { x: 100 });
    move({ x: 300 });

    expect(slot().at(2)).toBeUndefined();
  });

  it('can be refused', () => {
    const onSelectSlot = vi.fn();
    setup({ canSelectSlot: () => false, onSelectSlot });

    drag('track', 350);

    expect(onSelectSlot).not.toHaveBeenCalled();
    expect(state().selection.slot).toBeNull();
  });

  it('accepts a slot its predicate allows', () => {
    const onSelectSlot = vi.fn();
    setup({ canSelectSlot: () => true, onSelectSlot });

    drag('track', 350);

    expect(onSelectSlot).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['slot selection is off', { interactions: { selectSlot: false } }, {}],
    ['a secondary button is used', {}, { button: 2 }],
  ])('does not start when %s', (_name, options, point) => {
    setup(options);

    down('track', { x: 150, ...point });
    move({ x: 350 });

    expect(state().slotDraft).toBeNull();
  });
});

describe('touch', () => {
  it('starts a move after a long press', () => {
    vi.useFakeTimers();
    const { onEventUpdate } = setup();

    down('bar-1', { x: 150, touch: true });
    move({ x: 152, touch: true });
    expect(overlay()).toBeNull();
    act(() => vi.advanceTimersByTime(250));
    expect(overlay()).not.toBeNull();
    move({ x: 350, touch: true });
    up({ x: 350, touch: true });

    expect(committed(onEventUpdate)).toEqual(['2026-03-04T00:00', '2026-03-07T00:00', 'drag']);
  });

  it('gives way to scrolling when the finger travels before the delay', () => {
    vi.useFakeTimers();
    const { onEventUpdate } = setup();

    down('bar-1', { x: 150, touch: true });
    move({ x: 350, touch: true });
    act(() => vi.advanceTimersByTime(250));
    up({ x: 350, touch: true });

    expect(overlay()).toBeNull();
    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it('waits for the long press before resizing', () => {
    vi.useFakeTimers();
    setup();

    down('end-1', { x: 400, touch: true });
    expect(indicator()).toBeNull();
    act(() => vi.advanceTimersByTime(250));

    expect(indicator()).not.toBeNull();
    expect(state().drag?.kind).toBe('resize-end');
  });
});

describe('consumer-rendered previews', () => {
  const previews = { renderDragPreview: () => null, renderResizeIndicator: () => null };

  it('positions the preview, shows it, and leaves it mounted', () => {
    setup({ ...previews, customDom: true });

    drag('bar-1', 350);

    const preview = screen.getByTestId('custom-move');
    expect(preview.style.visibility).toBe('visible');
    expect(preview.style.transform).toBe('translate3d(300px, 25px, 0px)');
    expect(overlay()).toBeNull();
  });

  it('positions the resize indicator, shows it, and leaves it mounted', () => {
    setup({ ...previews, customDom: true });

    drag('end-1', 600);

    const preview = screen.getByTestId('custom-resize');
    expect(preview.style.visibility).toBe('visible');
    expect(preview.style.transform).toBe('translate3d(600px, 25px, 0px)');
    expect(indicator()).toBeNull();
  });

  it.each(['bar-1', 'end-1'])(
    'carries on while the preview from %s is not mounted yet',
    (handle) => {
      const { onEventUpdate } = setup(previews);

      drag(handle, 600);

      expect(onEventUpdate).toHaveBeenCalledTimes(1);
    },
  );
});

describe('edge auto-scroll', () => {
  const frames: FrameRequestCallback[] = [];
  const nextFrame = () => act(() => frames.splice(0).forEach((frame) => frame(0)));

  beforeEach(() => {
    frames.length = 0;
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  /** A viewport that can scroll between 0 and 200px, starting in the middle. */
  function scrollable() {
    let left = 100;
    Object.defineProperty(screen.getByTestId('viewport'), 'scrollLeft', {
      get: () => left,
      set: (next: number) => {
        left = Math.min(Math.max(next, 0), 200);
      },
    });
    return () => left;
  }

  it.each([
    ['right', 1000, 114],
    ['left', 0, 86],
  ])('pans towards the %s edge while the pointer rests there', (_name, x, expected) => {
    setup();
    const scrollLeft = scrollable();

    down('bar-1', { x: 150 });
    move({ x });
    move({ x });
    expect(frames).toHaveLength(1);
    screen.getByTestId('axis').getBoundingClientRect = () => rect(-200, 0, 1400, 20);
    const before = must(state().drag).proposedStart;
    nextFrame();

    expect(scrollLeft()).toBe(expected);
    expect(must(state().drag).proposedStart).not.toEqual(before);
    expect(frames).toHaveLength(1);
  });

  it('stops at the end of the scroll range', () => {
    setup();
    const scrollLeft = scrollable();

    down('bar-1', { x: 150 });
    move({ x: 1000 });
    for (let frame = 0; frame < 20; frame += 1) nextFrame();

    expect(scrollLeft()).toBe(200);
    expect(frames).toHaveLength(0);
  });

  it('rests while the pointer is away from the edges', () => {
    setup();
    const scrollLeft = scrollable();

    down('bar-1', { x: 150 });
    move({ x: 500 });
    nextFrame();

    expect(scrollLeft()).toBe(100);
    expect(frames).toHaveLength(0);
  });

  it('keeps panning when the axis has gone', () => {
    setup();
    const scrollLeft = scrollable();

    down('bar-1', { x: 150 });
    move({ x: 1000 });
    screen.getByTestId('axis').removeAttribute('data-gantt-axis');
    nextFrame();

    expect(scrollLeft()).toBe(114);
  });

  it('has nothing to pan without a timeline pane', () => {
    setup({ pane: false });
    const scrollLeft = scrollable();

    down('bar-1', { x: 150 });
    move({ x: 1000 });
    nextFrame();

    expect(scrollLeft()).toBe(100);
  });

  it('stops when a drop predicate cancels the gesture mid-pan', () => {
    let abort = false;
    setup({
      canDropEvent: () => {
        if (abort) cancelActiveGanttGestures();
        return true;
      },
    });
    const scrollLeft = scrollable();

    down('bar-1', { x: 150 });
    move({ x: 1000 });
    screen.getByTestId('axis').getBoundingClientRect = () => rect(-200, 0, 1400, 20);
    abort = true;
    nextFrame();
    nextFrame();

    expect(scrollLeft()).toBe(114);
    expect(frames).toHaveLength(0);
  });
});

describe('gesture bookkeeping', () => {
  it('reports a drag as recent for a quarter of a second', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);

    markGestureEnd();
    now.mockReturnValue(1249);
    expect(wasRecentDrag()).toBe(true);
    now.mockReturnValue(1250);

    expect(wasRecentDrag()).toBe(false);
  });

  it('aborts a gesture in flight when the view unmounts', () => {
    function View() {
      useGanttGestureTeardown();
      return null;
    }
    setup();
    const view = render(<View />);
    down('bar-1', { x: 150 });
    move({ x: 350 });

    view.unmount();

    expect(overlay()).toBeNull();
    expect(state().drag).toBeNull();
  });
});

describe('gestures that overlap or cancel themselves', () => {
  const second = () =>
    task({ id: '2', title: 'Review', start: at('2026-03-06'), end: at('2026-03-07') });

  it('commits each of two simultaneous moves with its own dates', () => {
    const { onEventUpdate } = setup({ defaultEvents: [task(), second()] });

    down('bar-1', { x: 150, id: 1 });
    down('bar-2', { x: 150, id: 2 });
    move({ x: 250, id: 1 });
    move({ x: 450, id: 2 });
    up({ x: 250, id: 1 });
    up({ x: 450, id: 2 });

    expect(
      onEventUpdate.mock.calls.map(([update]) => [
        update.event.id,
        iso(update.start),
        iso(update.end),
      ]),
    ).toEqual([
      ['1', '2026-03-03T00:00', '2026-03-06T00:00'],
      ['2', '2026-03-09T00:00', '2026-03-10T00:00'],
    ]);
  });

  it('commits each of two simultaneous slot drafts with its own range', () => {
    const onSelectSlot = vi.fn<(slot: { start: Date; end: Date }) => void>();
    setup({ onSelectSlot });

    down('track', { x: 100, id: 1 });
    down('track', { x: 600, id: 2 });
    move({ x: 300, id: 1 });
    move({ x: 800, id: 2 });
    up({ x: 300, id: 1 });
    up({ x: 800, id: 2 });

    expect(onSelectSlot.mock.calls.map(([slot]) => [iso(slot.start), iso(slot.end)])).toEqual([
      ['2026-03-02T00:00', '2026-03-04T00:00'],
      ['2026-03-07T00:00', '2026-03-09T00:00'],
    ]);
  });

  it('leaves nothing behind when canDropEvent cancels the gesture', () => {
    const { onEventUpdate } = setup({
      canDropEvent: () => {
        cancelActiveGanttGestures();
        return true;
      },
    });

    drag('bar-1', 350);

    expect(state().drag).toBeNull();
    expect(document.body).not.toHaveClass('gantt-dragging');
    expect(document.body.style.cursor).toBe('');
    expect(overlay()).toBeNull();
    expect(onEventUpdate).not.toHaveBeenCalled();
  });

  it('leaves no draft behind when canSelectSlot cancels the gesture', () => {
    setup({
      canSelectSlot: () => {
        cancelActiveGanttGestures();
        return true;
      },
    });

    down('track', { x: 100 });
    move({ x: 300 });

    expect(state().slotDraft).toBeNull();
    expect(document.body).not.toHaveClass('gantt-dragging');
  });
});
