import {
  defaultEventCalendarCore,
  EventCalendar,
  EventCalendarViewContext,
  useEventCalendar,
  type EventCalendarApi,
  type EventCalendarProps,
} from '@repo/ui/components/event-calendar/event-calendar';
import type * as DndModule from '@repo/ui/components/event-calendar/event-calendar-dnd';
import {
  createEventCalendarChip,
  type EventCalendarEventProps,
} from '@repo/ui/components/event-calendar/event-calendar-event';
import type {
  CalendarEvent,
  CalendarView,
  EventCalendarSegment,
} from '@repo/ui/components/event-calendar/event-calendar-types';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { renderToString } from 'react-dom/server';

// "Today" must not depend on the day the suite runs. Only Date is faked, so timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-04-15T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const gestures = vi.hoisted(() => ({
  beginMove: vi.fn(),
  beginResize: vi.fn(),
  markChipPress: vi.fn(),
  wasRecentDrag: vi.fn(() => false),
}));

vi.mock('@repo/ui/components/event-calendar/event-calendar-dnd', async (importOriginal) => ({
  ...(await importOriginal<typeof DndModule>()),
  markChipPress: gestures.markChipPress,
  wasRecentDrag: gestures.wasRecentDrag,
}));

// The chip is built with stubbed gestures; the drag engine has its own tests.
const { EventCalendarEvent, useEventCalendarEventChip } = createEventCalendarChip({
  ...defaultEventCalendarCore,
  useEventCalendarGestures: () => ({
    beginMove: gestures.beginMove,
    beginResize: gestures.beginResize,
    beginCreate: () => {},
    canDrag: () => true,
    canResize: () => true,
  }),
});

beforeEach(() => vi.clearAllMocks());

const at = (iso: string): Date => new Date(`${iso}Z`);

interface SegmentOptions {
  event?: Partial<CalendarEvent>;
  segment?: Partial<EventCalendarSegment>;
  recurring?: boolean;
}

const makeSegment = ({
  event,
  segment,
  recurring = false,
}: SegmentOptions = {}): EventCalendarSegment => {
  const full: CalendarEvent = {
    id: '1',
    title: 'Review',
    start: at('2026-03-18T09:00:00'),
    end: at('2026-03-18T10:00:00'),
    ...event,
  };
  return {
    occurrence: {
      key: 'k1',
      eventId: full.id,
      event: full,
      start: full.start,
      end: full.end,
      allDay: full.allDay ?? false,
      isRecurring: recurring,
    },
    day: at('2026-03-18T00:00:00'),
    isStart: true,
    isEnd: true,
    continuesBefore: false,
    continuesAfter: false,
    startMin: 540,
    endMin: 600,
    ...segment,
  };
};

const allDayEvent: Partial<CalendarEvent> = {
  allDay: true,
  start: at('2026-03-18T00:00:00'),
  end: at('2026-03-19T00:00:00'),
};

interface ChipOptions {
  view?: CalendarView;
  chip?: Partial<EventCalendarEventProps>;
  root?: EventCalendarProps;
}

const tree = ({ view = 'week', chip, root }: ChipOptions = {}): React.JSX.Element => (
  <EventCalendar timeZone="UTC" defaultDate={at('2026-03-18T12:00:00')} {...root}>
    <EventCalendarViewContext.Provider value={{ view }}>
      <EventCalendarEvent segment={makeSegment()} {...chip} />
    </EventCalendarViewContext.Provider>
  </EventCalendar>
);

const renderChip = (options?: ChipOptions): ReturnType<typeof render> => render(tree(options));
const chipElement = (): Element | null =>
  document.querySelector('[data-slot=event-calendar-event]');
const handles = (): string[] =>
  [...document.querySelectorAll('[data-slot=event-calendar-resize-handle]')].map(
    (handle) => handle.getAttribute('data-edge') ?? '',
  );
const dot = (name: string): Element | null => document.querySelector(`[data-slot=${name}]`);

describe('EventCalendarEvent content', () => {
  it('stacks title over time on a long timed block, without a dot', () => {
    renderChip();

    expect(chipElement()).toHaveTextContent('Review9:00 AM - 10:00 AM');
    expect(chipElement()).toHaveAccessibleName('Review, 9:00 AM - 10:00 AM');
    expect(chipElement()).toHaveAttribute('title', 'Review, 9:00 AM - 10:00 AM');
    expect(dot('event-calendar-event-dot')).toBeNull();
    expect(screen.getByText('Review').className).toContain('mask-image');
  });

  it('keeps a short block on one truncated row', () => {
    renderChip({
      chip: { segment: makeSegment({ segment: { startMin: undefined, endMin: undefined } }) },
    });

    expect(screen.getByText('Review')).toHaveClass('truncate');
    expect(screen.getByText('Review').className).not.toContain('mask-image');
  });

  it('shows a dot and only the start time in a month cell, and a repeat mark', () => {
    renderChip({ view: 'month', chip: { segment: makeSegment({ recurring: true }) } });

    expect(chipElement()).toHaveTextContent('Review9:00 AM');
    expect(chipElement()).not.toHaveTextContent('10:00');
    expect(dot('event-calendar-event-dot')).not.toBeNull();
    expect(chipElement()).toHaveAttribute('data-recurring');
    expect(chipElement()?.querySelector('svg')).not.toBeNull();
  });

  it('leaves the time off an all-day bar and off later segments', () => {
    renderChip({ view: 'month', chip: { segment: makeSegment({ event: allDayEvent }) } });

    expect(chipElement()).toHaveTextContent(/^Review$/);
    expect(chipElement()).toHaveAttribute('data-all-day');
  });

  it.each([
    ['an all-day event', allDayEvent, 'All day'],
    [
      'a day in the middle of a span',
      { start: at('2026-03-17T09:00:00'), end: at('2026-03-20T10:00:00') },
      'All day',
    ],
    [
      'the first day of a span',
      { start: at('2026-03-18T09:00:00'), end: at('2026-03-20T10:00:00') },
      'From 9:00 AM',
    ],
    [
      'the last day of a span',
      { start: at('2026-03-16T09:00:00'), end: at('2026-03-18T10:00:00') },
      'Until 10:00 AM',
    ],
    ['a single day', {}, '9:00 AM - 10:00 AM'],
  ])('words the agenda time for %s', (_name, event, text) => {
    renderChip({ view: 'agenda', chip: { segment: makeSegment({ event, recurring: true }) } });

    expect(chipElement()).toHaveTextContent(`${text}Review`);
    expect(dot('event-calendar-agenda-dot')).not.toBeNull();
    expect(chipElement()).not.toHaveAttribute('aria-pressed');
  });

  it('prefers children, then the render prop for the view', () => {
    const renderEvent = (): string => 'from renderEvent';
    const renderAgendaEvent = (): string => 'from renderAgendaEvent';
    const root: EventCalendarProps = { renderEvent, renderAgendaEvent };

    const { rerender } = render(tree({ root }));
    expect(chipElement()).toHaveTextContent('from renderEvent');

    rerender(tree({ view: 'agenda', root }));
    expect(chipElement()).toHaveTextContent('from renderAgendaEvent');

    rerender(tree({ root, chip: { children: 'own content' } }));
    expect(chipElement()).toHaveTextContent(/^own content/);
  });

  it('takes the event color, else the primary color', () => {
    const { rerender } = render(tree());
    expect(chipElement()?.getAttribute('style')).toContain(
      '--ec-event-color: var(--color-primary)',
    );

    rerender(tree({ chip: { segment: makeSegment({ event: { color: 'red' } }) } }));
    expect(chipElement()?.getAttribute('style')).toContain('--ec-event-color: red');
  });

  it('can be rendered as another element', () => {
    renderChip({ chip: { render: <div /> } });

    expect(chipElement()?.tagName).toBe('DIV');
  });

  it('announces continuation and squares the cut corners', () => {
    renderChip({
      chip: { segment: makeSegment({ segment: { continuesBefore: true, continuesAfter: true } }) },
    });

    expect(chipElement()).toHaveAccessibleName('Review, 9:00 AM - 10:00 AM, continues');
    expect(chipElement()).toHaveClass('rounded-s-none', 'rounded-e-none');
  });

  it('lets i18n rewrite the labels', () => {
    renderChip({
      chip: { segment: makeSegment({ segment: { continuesAfter: true } }) },
      root: {
        i18n: {
          functions: {
            formatEventLabel: () => undefined,
            formatEventAriaLabel: (title, _time, continues) => `${title}|${String(continues)}`,
          },
        },
      },
    });

    expect(chipElement()).toHaveAccessibleName('Review|true');
    expect(chipElement()).not.toHaveAttribute('title');
  });

  it('marks a finished event as past on the client only', () => {
    const upcoming = makeSegment({ event: { end: at('2999-01-01T00:00:00') } });
    const { rerender } = render(tree());
    expect(chipElement()).toHaveAttribute('data-past');
    rerender(tree({ chip: { segment: upcoming } }));
    expect(chipElement()).not.toHaveAttribute('data-past');

    const html = renderToString(tree());
    expect(html).not.toContain('data-past');
  });
});

describe('EventCalendarEvent state and interaction', () => {
  it('toggles selection on click and reports both clicks', () => {
    const onEventClick = vi.fn();
    const onEventDoubleClick = vi.fn();
    renderChip({ root: { onEventClick, onEventDoubleClick } });
    expect(chipElement()).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button'));
    fireEvent.doubleClick(screen.getByRole('button'));

    expect(chipElement()).toHaveAttribute('aria-pressed', 'true');
    expect(chipElement()).toHaveAttribute('data-selected');
    expect(onEventClick).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'k1' }),
      expect.anything(),
    );
    expect(onEventDoubleClick).toHaveBeenCalledTimes(1);
  });

  it('does not select after a drag, when the consumer prevents it, or in the agenda', () => {
    const onSelectionChange = vi.fn();
    const onEventClick = vi.fn((_occurrence, event: React.MouseEvent) => event.preventDefault());
    const { rerender } = render(tree({ root: { onSelectionChange, onEventClick } }));

    fireEvent.click(screen.getByRole('button'));
    gestures.wasRecentDrag.mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('button'));
    expect(onEventClick).toHaveBeenCalledTimes(1);

    rerender(tree({ view: 'agenda', root: { onSelectionChange } }));
    fireEvent.click(screen.getByRole('button'));
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('starts a move on press where the chip is interactive', () => {
    const { rerender } = render(tree());
    fireEvent.pointerDown(screen.getByRole('button'));
    expect(gestures.beginMove).toHaveBeenCalledTimes(1);

    rerender(tree({ view: 'agenda' }));
    fireEvent.pointerDown(screen.getByRole('button'));

    expect(gestures.beginMove).toHaveBeenCalledTimes(1);
    expect(gestures.markChipPress).toHaveBeenCalledTimes(2);
  });

  it('follows the drag and selection state, except as an inert preview', () => {
    const apiRef = createRef<EventCalendarApi>();
    const segment = makeSegment();
    const root: EventCalendarProps = {
      apiRef,
      defaultSelection: { eventKeys: ['k1'], slot: null },
      eventTooltip: true,
    };
    const { rerender } = render(
      tree({ root: { ...root, eventTooltip: false }, chip: { segment } }),
    );
    expect(chipElement()).toHaveAttribute('data-selected');
    expect(chipElement()).not.toHaveAttribute('data-preview');

    rerender(tree({ root, chip: { segment, preview: true } }));

    expect(chipElement()).toHaveAttribute('data-preview');
    expect(chipElement()).toHaveAttribute('aria-hidden', 'true');
    expect(chipElement()).toHaveAttribute('tabindex', '-1');
    expect(chipElement()).not.toHaveAttribute('data-selected');
    expect(chipElement()).not.toHaveAttribute('aria-pressed');
    expect(chipElement()).not.toHaveAttribute('title');
    expect(handles()).toEqual([]);
  });

  it('dims while its occurrence is being dragged', () => {
    const segment = makeSegment();
    const Dragger = (): React.JSX.Element => {
      const instance = useEventCalendar();
      return (
        <button
          type="button"
          onClick={() =>
            instance.internals.setDrag({
              kind: 'move',
              occurrence: segment.occurrence,
              proposedStart: segment.occurrence.start,
              proposedEnd: segment.occurrence.end,
              proposedAllDay: false,
              proposedDayGranular: false,
              valid: true,
            })
          }
        >
          drag
        </button>
      );
    };
    render(
      <EventCalendar timeZone="UTC">
        <EventCalendarViewContext.Provider value={{ view: 'week' }}>
          <EventCalendarEvent segment={segment} />
        </EventCalendarViewContext.Provider>
        <Dragger />
      </EventCalendar>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'drag' }));

    expect(chipElement()).toHaveAttribute('data-dragging');
  });
});

describe('EventCalendarEvent resize handles', () => {
  it('offers both edges of a timed block and starts a resize from each', () => {
    renderChip({ root: { classNames: { resizeGrip: 'grip-hook', resizeHandle: 'handle-hook' } } });

    for (const handle of document.querySelectorAll('[data-slot=event-calendar-resize-handle]')) {
      expect(handle).toHaveClass('cursor-ns-resize', 'handle-hook');
      fireEvent.pointerDown(handle);
    }

    expect(handles()).toEqual(['start', 'end']);
    expect(gestures.beginResize.mock.calls.map((call) => call.at(2))).toEqual(['start', 'end']);
    expect(dot('event-calendar-resize-grip')).toHaveClass('grip-hook', 'w-2.5');
  });

  it.each<CalendarView>(['month', 'week'])(
    'offers side edges on an all-day bar in the %s view',
    (view) => {
      renderChip({ view, chip: { segment: makeSegment({ event: allDayEvent }) } });

      for (const handle of document.querySelectorAll('[data-slot=event-calendar-resize-handle]')) {
        expect(handle).toHaveClass('cursor-ew-resize');
        fireEvent.pointerDown(handle);
      }

      expect(handles()).toEqual(['start', 'end']);
      expect(gestures.beginResize).toHaveBeenCalledTimes(2);
    },
  );

  it.each<SegmentOptions>([
    { segment: { isStart: false, isEnd: false } },
    { segment: { isStart: false, isEnd: false }, event: allDayEvent },
    { event: { readOnly: true } },
    { event: { resizable: false } },
  ])('offers none for %o', (options) => {
    renderChip({ chip: { segment: makeSegment(options) } });

    expect(handles()).toEqual([]);
  });

  it('follows the resize interaction', () => {
    renderChip({ root: { interactions: { resize: false } } });

    expect(handles()).toEqual([]);
  });
});

describe('EventCalendarEvent tooltip', () => {
  const tooltip = (): Element | null => document.querySelector('[data-slot=tooltip-content]');

  it('replaces the native title with a styled tooltip', async () => {
    renderChip({
      root: {
        eventTooltip: { delay: 0, side: 'bottom' },
        classNames: { eventTooltip: 'tip-hook' },
      },
    });
    expect(chipElement()).not.toHaveAttribute('title');

    await userEvent.hover(screen.getByRole('button'));

    expect(await screen.findByText('Review, 9:00 AM - 10:00 AM')).toHaveClass('tip-hook');
  });

  it('shows custom content, or the label when the renderer declines', async () => {
    const { unmount } = render(
      tree({ root: { eventTooltip: { delay: 0 }, renderEventTooltip: () => 'custom tip' } }),
    );
    await userEvent.hover(screen.getByRole('button'));
    expect(await screen.findByText('custom tip')).toBeInTheDocument();
    unmount();

    renderChip({ root: { eventTooltip: true, renderEventTooltip: () => false } });
    act(() => screen.getByRole('button').focus());
    await userEvent.hover(screen.getByRole('button'));
    expect(
      await screen.findByText('Review, 9:00 AM - 10:00 AM', undefined, { timeout: 2000 }),
    ).toBeInTheDocument();
  });

  it('has none when there is no label to show', async () => {
    renderChip({
      root: {
        eventTooltip: { delay: 0 },
        i18n: { functions: { formatEventLabel: () => undefined } },
      },
    });

    await userEvent.hover(screen.getByRole('button'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(tooltip()).toBeNull();
  });
});

describe('useEventCalendarEventChip', () => {
  const Probe = (): React.JSX.Element => {
    const { occurrence, isSelected } = useEventCalendarEventChip();
    return <span>{`${occurrence.event.title}:${String(isSelected)}`}</span>;
  };

  it('gives chip content its subject', () => {
    renderChip({ chip: { children: <Probe /> } });

    expect(screen.getByText('Review:false')).toBeInTheDocument();
  });

  it('throws outside a chip', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Probe />)).toThrow('useEventCalendarEventChip must be used within');
    vi.restoreAllMocks();
  });
});
