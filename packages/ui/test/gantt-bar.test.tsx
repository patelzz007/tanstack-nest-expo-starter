import { ContextMenuItem } from '@repo/ui/components/context-menu';
import { Gantt, type GanttApi, type GanttProps } from '@repo/ui/components/gantt/gantt';
import {
  GANTT_COLORS,
  GanttBar,
  useGanttBarContext,
  type GanttBarProps,
} from '@repo/ui/components/gantt/gantt-bar';
import { cancelActiveGanttGestures, markGestureEnd } from '@repo/ui/components/gantt/gantt-dnd';
import type { GanttEvent, GanttSegment } from '@repo/ui/components/gantt/gantt-types';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { renderToString } from 'react-dom/server';

// Views read the clock (today, the now line, past bars), so what these tests reach would
// otherwise depend on the day they run. A Wednesday inside the fixtures' month.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-18T12:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (iso: string) => new Date(iso.includes('T') ? `${iso}Z` : `${iso}T00:00:00Z`);

const task = (over: Partial<GanttEvent> = {}): GanttEvent => ({
  id: '1',
  title: 'Draft',
  resourceId: 'design',
  start: at('2026-03-02T09:00:00'),
  end: at('2026-03-02T17:00:00'),
  ...over,
});

function segmentOf(
  event: GanttEvent,
  { isRecurring = false, ...over }: Partial<GanttSegment> & { isRecurring?: boolean } = {},
): GanttSegment {
  return {
    occurrence: {
      key: `${event.id}::${event.start.toISOString()}`,
      eventId: event.id,
      event,
      start: event.start,
      end: event.end,
      allDay: event.allDay ?? false,
      isRecurring,
    },
    day: event.start,
    isStart: true,
    isEnd: true,
    continuesBefore: false,
    continuesAfter: false,
    ...over,
  };
}

interface Setup {
  event?: Partial<GanttEvent>;
  segment?: Partial<GanttSegment> & { isRecurring?: boolean };
  bar?: Omit<GanttBarProps, 'segment'>;
  gantt?: Partial<GanttProps>;
}

const resources = [
  { id: 'design', title: 'Design team', children: [{ id: 'icons', title: 'Icon set' }] },
];

function tree({ event, segment, bar, gantt }: Setup) {
  const value = task(event);
  return (
    <Gantt
      timeZone="UTC"
      defaultDate={at('2026-03-05')}
      defaultScale="month"
      resources={resources}
      defaultEvents={[value]}
      {...gantt}
    >
      <GanttBar segment={segmentOf(value, segment)} {...bar} />
    </Gantt>
  );
}

const setup = (options: Setup = {}) => render(tree(options));
const bar = () => screen.getByRole('button', { name: /^Draft/ });
const slot = (name: string) => bar().querySelector(`[data-slot=${name}]`);

const press = (element: Element, clientX: number) =>
  fireEvent.pointerDown(element, {
    button: 0,
    pointerId: 1,
    clientX,
    clientY: 0,
    pointerType: 'mouse',
  });
const travel = (clientX: number) =>
  act(() => void fireEvent.pointerMove(window, { pointerId: 1, clientX, clientY: 0 }));

/** Base UI opens the hover tooltip after a 500ms rest. */
const hover = async () => {
  await userEvent.hover(bar());
  await act(() => new Promise((resolve) => setTimeout(resolve, 600)));
};
/** A move or resize reads the time axis from the gantt view around the bar. */
function mountTrack() {
  const view = bar().parentElement;
  view?.setAttribute('data-slot', 'gantt-view');
  const axis = document.createElement('div');
  axis.dataset.ganttAxis = '';
  axis.dataset.ganttRangeStart = String(at('2026-03-01').getTime());
  axis.dataset.ganttRangeEnd = String(at('2026-03-11').getTime());
  const box = { x: 0, y: 0, left: 0, top: 0, right: 1000, bottom: 20, width: 1000, height: 20 };
  axis.getBoundingClientRect = () => ({ ...box, toJSON: () => box });
  view?.append(axis);
}
const tooltip = () => document.querySelector('[data-slot=tooltip-content]');

beforeEach(() => {
  // well clear of any drag another test ended
  markGestureEnd();
  const now = performance.now.bind(performance);
  vi.spyOn(performance, 'now').mockImplementation(() => now() + 1000);
});

afterEach(() => {
  act(() => cancelActiveGanttGestures());
  vi.restoreAllMocks();
});

describe('GanttBar content', () => {
  it('shows the title and time, and names the row in its label', () => {
    setup();

    expect(bar()).toHaveTextContent('Draft9:00 AM - 5:00 PM');
    expect(bar()).toHaveAccessibleName('Draft, 9:00 AM - 5:00 PM, Design team');
    expect(bar()).toHaveAttribute('type', 'button');
    expect(bar()).toHaveAttribute('data-slot', 'gantt-bar');
    expect(bar().querySelector('svg')).toBeNull();
  });

  it.each([
    ['an all-day bar', { event: { allDay: true } }],
    ['a later slice', { segment: { isStart: false } }],
  ])('leaves the time out of %s', (_name, options) => {
    setup(options);

    expect(bar()).toHaveTextContent(/^Draft$/);
  });

  it('marks a recurring occurrence', () => {
    setup({ segment: { isRecurring: true } });

    expect(bar()).toHaveAttribute('data-recurring', 'true');
    expect(bar().querySelector('svg')).toBeInTheDocument();
  });

  it.each([
    ['a nested row', 'icons', 'Icon set'],
    ['a row that is not in the tree', 'ghost', '5:00 PM'],
    ['no row', undefined, '5:00 PM'],
  ])('labels a bar in %s', (_name, resourceId, last) => {
    setup({ event: { resourceId } });

    expect(bar().getAttribute('aria-label')).toMatch(new RegExp(`${last}$`));
  });

  it('prefers the row title it is given', () => {
    setup({ bar: { rowTitle: 'Given row' } });

    expect(bar()).toHaveAccessibleName(/Given row$/);
  });

  it('drops the default content when the label sits outside', () => {
    setup({ bar: { labelOutside: true } });

    expect(bar()).toHaveTextContent(/^$/);
    expect(bar()).toHaveAttribute('data-label-outside', 'true');
  });

  it('takes its colour from the event, defaulting to the primary', () => {
    const { unmount } = setup();
    expect(bar().style.getPropertyValue('--gantt-event-color')).toBe('var(--color-primary)');
    unmount();

    setup({ event: { color: GANTT_COLORS.at(0)?.value } });

    expect(bar().style.getPropertyValue('--gantt-event-color')).toBe('var(--color-blue-500)');
  });

  it('rounds off the ends it continues past, and takes extra classes and attributes', () => {
    setup({
      segment: { continuesBefore: true, continuesAfter: true },
      bar: { className: 'mine', title: 'hint', render: <button data-custom="yes" /> },
      gantt: { classNames: { event: 'themed' } },
    });

    expect(bar()).toHaveClass('rounded-s-none', 'rounded-e-none', 'mine', 'themed');
    expect(bar()).toHaveAttribute('title', 'hint');
    expect(bar()).toHaveAttribute('data-custom', 'yes');
    expect(bar()).toHaveAccessibleName(/continues$/);
  });

  it('gives custom content the bar context', () => {
    function Probe() {
      const { occurrence, segment, isDragging, isSelected } = useGanttBarContext();
      return (
        <span>{`${occurrence.eventId} ${String(segment.isStart)} ${String(isDragging)} ${String(isSelected)}`}</span>
      );
    }

    setup({ bar: { children: <Probe /> } });

    expect(bar()).toHaveTextContent('1 true false false');
  });

  it('refuses the context outside a bar', () => {
    function Probe() {
      useGanttBarContext();
      return null;
    }
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Probe />)).toThrow('useGanttBarContext must be used within <GanttBar>');
  });

  it('lets renderEvent replace the content but not the progress fill', () => {
    setup({
      event: { progress: 100 },
      gantt: { renderEvent: ({ occurrence }) => <b>{occurrence.event.title}!</b> },
    });

    expect(bar()).toHaveTextContent('Draft!');
    expect(slot('gantt-bar-progress')).toHaveStyle({ width: '100%' });
    expect(bar().querySelector('svg')).toBeNull();
  });
});

describe('GanttBar progress', () => {
  it.each([
    [-5, '0'],
    [41.6, '42'],
    [130, '100'],
  ])('shows %s as %s percent', (progress, shown) => {
    setup({ event: { progress } });

    expect(bar()).toHaveAttribute('data-progress', shown);
    expect(slot('gantt-bar-progress')).toHaveStyle({ width: `${shown}%` });
    expect(bar()).toHaveAccessibleName(new RegExp(`${shown}% complete`));
  });

  it('adds a done mark at completion', () => {
    setup({ event: { progress: 100 } });

    expect(bar()).toHaveAttribute('data-completed', 'true');
    expect(bar().querySelector('svg')).toBeInTheDocument();
  });

  it.each([undefined, Number.NaN, Number.POSITIVE_INFINITY])('shows none for %s', (progress) => {
    setup({ event: { progress } });

    expect(bar()).not.toHaveAttribute('data-progress');
    expect(slot('gantt-bar-progress')).toBeNull();
  });
});

describe('GanttBar milestones', () => {
  const instant = { end: at('2026-03-02T09:00:00'), progress: 100 };

  it('is a diamond with no body or resize handles', () => {
    setup({ event: instant });

    expect(bar()).toHaveAttribute('data-milestone', 'true');
    expect(slot('gantt-bar-milestone')).toBeInTheDocument();
    expect(slot('gantt-bar-progress')).toBeNull();
    expect(slot('gantt-resize-handle')).toBeNull();
    expect(bar()).toHaveAccessibleName(/milestone/);
  });

  it('rings the diamond when selected', async () => {
    setup({ event: instant });

    await userEvent.click(bar());

    expect(slot('gantt-bar-milestone')).toHaveClass('ring-2');
    expect(bar()).toHaveAttribute('data-selected', 'true');
  });

  it('leaves the drawing to renderEvent', () => {
    setup({ event: instant, gantt: { renderEvent: () => 'custom' } });

    expect(slot('gantt-bar-milestone')).toBeNull();
    expect(bar()).toHaveTextContent('custom');
  });
});

describe('GanttBar baseline', () => {
  const planned = {
    baselineStart: at('2026-03-02T08:00:00'),
    baselineEnd: at('2026-03-02T12:00:00'),
  };

  it('labels the planned range and how far the bar is from it', async () => {
    setup({ event: planned });

    expect(bar()).toHaveAttribute('data-baseline', 'true');
    expect(bar()).toHaveAttribute('data-baseline-variance', 'late');
    expect(bar()).toHaveAccessibleName(/Planned 8:00 AM - 12:00 PM/);

    await hover();

    expect(tooltip()).toHaveTextContent('Draft9:00 AM - 5:00 PMPlanned 8:00 AM - 12:00 PM');
  });

  it('says nothing about it when baselines are switched off', () => {
    setup({ event: planned, gantt: { baselineBars: false } });

    expect(bar()).not.toHaveAttribute('data-baseline');
    expect(bar()).not.toHaveAccessibleName(/Planned/);
  });
});

describe('GanttBar past state', () => {
  it('marks a bar that has ended', () => {
    vi.spyOn(Date, 'now').mockReturnValue(at('2026-03-03').getTime());

    setup();

    expect(bar()).toHaveAttribute('data-past', 'true');
  });

  it('does not mark one still to come', () => {
    vi.spyOn(Date, 'now').mockReturnValue(at('2026-03-01').getTime());

    setup();

    expect(bar()).not.toHaveAttribute('data-past');
  });

  it('marks nothing in server markup, which reads no clock', () => {
    vi.spyOn(Date, 'now').mockReturnValue(at('2026-03-03').getTime());

    const html = renderToString(tree({}));

    expect(html).toContain('data-slot="gantt-bar"');
    expect(html).not.toContain('data-past');
  });
});

describe('GanttBar events', () => {
  it('selects and reports clicks and double clicks', async () => {
    const onEventClick = vi.fn();
    const onEventDoubleClick = vi.fn();
    const onSelectionChange = vi.fn();
    const onClick = vi.fn();
    setup({ gantt: { onEventClick, onEventDoubleClick, onSelectionChange }, bar: { onClick } });

    await userEvent.dblClick(bar());

    expect(onClick).toHaveBeenCalledTimes(2);
    expect(onEventClick).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: '1' }),
      expect.anything(),
    );
    expect(onEventDoubleClick).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: '1' }),
      expect.anything(),
    );
    expect(onSelectionChange).toHaveBeenCalled();
  });

  it('works without any handlers', async () => {
    setup();

    await userEvent.dblClick(bar());

    expect(bar()).toHaveAttribute('data-selected', 'true');
  });

  it('ignores the click that ends a drag', () => {
    const onEventClick = vi.fn();
    setup({ gantt: { onEventClick } });

    markGestureEnd();
    fireEvent.click(bar());

    expect(onEventClick).not.toHaveBeenCalled();
    expect(bar()).not.toHaveAttribute('data-selected');
  });

  it('starts a move from its body', () => {
    setup();
    mountTrack();

    press(bar(), 0);
    travel(50);

    expect(bar()).toHaveAttribute('data-dragging', 'true');
    expect(bar()).toHaveAttribute('data-drag-kind', 'move');
  });

  it.each(['start', 'end'])('starts a resize from its %s handle', (edge) => {
    const apiRef = createRef<GanttApi>();
    setup({ gantt: { apiRef } });
    const handle = bar().querySelector(`[data-edge=${edge}]`);
    if (!handle) throw new Error('missing handle');
    mountTrack();
    press(handle, 0);
    travel(50);

    expect(bar()).toHaveAttribute('data-drag-kind', `resize-${edge}`);
  });

  it.each([
    ['the first slice', { isEnd: false }, ['start']],
    ['the last slice', { isStart: false }, ['end']],
  ])('offers only the edge %s has', (_name, segment, edges) => {
    setup({ segment });

    const handles = [...bar().querySelectorAll('[data-slot=gantt-resize-handle]')];
    expect(handles.map((handle) => handle.getAttribute('data-edge'))).toEqual(edges);
  });
});

describe('GanttBar tooltip', () => {
  it('opens on hover and closes when the pointer leaves', async () => {
    setup();

    await hover();
    expect(tooltip()).toHaveTextContent('Draft9:00 AM - 5:00 PM');
    await userEvent.unhover(bar());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(tooltip()).toBeNull();
  });

  it('stays closed on keyboard focus', async () => {
    setup();

    await userEvent.tab();
    expect(bar()).toHaveFocus();

    expect(tooltip()).toBeNull();
  });

  it('gets out of the way while a gesture is in flight', async () => {
    setup();
    await hover();
    mountTrack();

    press(bar(), 0);
    travel(50);

    expect(tooltip()).toBeNull();
  });
});

describe('GanttBar menu', () => {
  it('opens the consumer menu on right click', async () => {
    setup({
      gantt: {
        renderEventMenu: ({ occurrence }) => (
          <ContextMenuItem>Remove {occurrence.event.title}</ContextMenuItem>
        ),
      },
    });

    fireEvent.contextMenu(bar());

    expect(await screen.findByRole('menuitem', { name: 'Remove Draft' })).toBeInTheDocument();
  });
});
