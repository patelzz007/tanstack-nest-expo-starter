import {
  EventCalendar,
  type EventCalendarApi,
  type EventCalendarProps,
} from '@repo/ui/components/event-calendar/event-calendar';
import { EventCalendarContent } from '@repo/ui/components/event-calendar/event-calendar-content';
import { EventCalendarNav } from '@repo/ui/components/event-calendar/event-calendar-nav';
import type {
  CalendarEvent,
  CalendarView,
} from '@repo/ui/components/event-calendar/event-calendar-types';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';

// "Today" must not depend on the day the suite runs. Only Date is faked, so timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const at = (iso: string) => new Date(`${iso}Z`);
const standup: CalendarEvent = {
  id: '1',
  title: 'Standup',
  start: at('2026-03-18T09:00:00'),
  end: at('2026-03-18T10:00:00'),
};
const events: CalendarEvent[] = [
  standup,
  {
    id: '2',
    title: 'Offsite',
    start: at('2026-03-24T00:00:00'),
    end: at('2026-03-27T00:00:00'),
    allDay: true,
  },
  {
    id: '3',
    title: 'Retro',
    start: at('2026-03-06T15:00:00'),
    end: at('2026-03-06T16:00:00'),
    recurrence: 'FREQ=WEEKLY;COUNT=3',
  },
];

const Calendar = (props: EventCalendarProps) => (
  <EventCalendar
    timeZone="UTC"
    defaultDate={at('2026-03-18T12:00:00')}
    defaultEvents={events}
    {...props}
  >
    <EventCalendarNav />
    <EventCalendarContent />
  </EventCalendar>
);

const chips = (name: RegExp) => screen.queryAllByRole('button', { name });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('EventCalendar', () => {
  it('renders a month with timed, multi-day and recurring events', () => {
    render(<Calendar />);

    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Standup, 9:00 AM - 10:00 AM' })).toBeInTheDocument();
    expect(chips(/^Offsite/).length).toBeGreaterThan(0);
    expect(chips(/^Retro/)).toHaveLength(3);
  });

  it('shows the view switcher hint on hover only, and drops it while the menu is open', async () => {
    render(<Calendar navTooltips={{ delay: 0 }} />);
    const switcher = screen.getByRole('button', { name: 'Select view' });

    await userEvent.hover(switcher);
    expect(await screen.findByText('Select view')).toBeInTheDocument();

    await userEvent.click(switcher);
    expect(await screen.findByRole('menu')).toBeInTheDocument();
    // Only the menu's own heading still reads "Select view": the hint is gone.
    expect(screen.getAllByText('Select view')).toHaveLength(1);
  });

  it('pages between months and reports the date', async () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    render(<Calendar onDateChange={onDateChange} />);

    await press('Next');
    expect(screen.getByRole('grid', { name: 'April 2026' })).toBeInTheDocument();
    await press('Previous');

    expect(onDateChange.mock.calls.map(([date]) => date.getUTCMonth())).toEqual([3, 2]);
  });

  it('holds a controlled date and view', async () => {
    const onDateChange = vi.fn();
    const onViewChange = vi.fn();
    render(
      <Calendar
        view="month"
        date={at('2026-03-18T12:00:00')}
        onDateChange={onDateChange}
        onViewChange={onViewChange}
      />,
    );

    await press('Next');
    await press('Select view');
    await userEvent.click(await screen.findByRole('menuitem', { name: /agenda/i }));

    expect(onDateChange).toHaveBeenCalledTimes(1);
    expect(onViewChange).toHaveBeenCalledWith('agenda');
    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeInTheDocument();
  });

  it.each<CalendarView>(['week', 'day', 'days', 'agenda'])(
    'shows the event in the %s view',
    (view) => {
      render(<Calendar defaultView={view} />);

      expect(screen.getByText('Standup')).toBeInTheDocument();
    },
  );

  it('shows resource columns in the resource view', () => {
    render(
      <Calendar
        defaultView="resource"
        resources={[{ id: 'alex', title: 'Alex' }]}
        defaultEvents={[{ ...standup, resourceId: 'alex' }]}
      />,
    );

    expect(screen.getByText('Alex')).toBeInTheDocument();
    expect(screen.getByText('Standup')).toBeInTheDocument();
  });

  it('shows the empty agenda message', () => {
    render(<Calendar defaultView="agenda" defaultEvents={[]} />);

    expect(screen.getByText('No events')).toBeInTheDocument();
  });

  it('reports a clicked event and the selection', async () => {
    const onEventClick = vi.fn();
    const onSelectionChange = vi.fn();
    render(<Calendar onEventClick={onEventClick} onSelectionChange={onSelectionChange} />);

    await press('Standup, 9:00 AM - 10:00 AM');

    expect(onEventClick).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: '1' }),
      expect.anything(),
    );
    expect(onSelectionChange).toHaveBeenCalled();
  });

  it('adds and removes events through the api', () => {
    const apiRef = createRef<EventCalendarApi>();
    const onEventsChange = vi.fn<(next: CalendarEvent[]) => void>();
    render(<Calendar apiRef={apiRef} onEventsChange={onEventsChange} />);

    act(() =>
      apiRef.current?.addEvent({
        id: '4',
        title: 'Demo',
        start: at('2026-03-19T13:00:00'),
        end: at('2026-03-19T14:00:00'),
      }),
    );
    expect(chips(/^Demo/)).toHaveLength(1);
    act(() => apiRef.current?.removeEvent('1'));

    expect(chips(/^Standup/)).toHaveLength(0);
    const [next] = onEventsChange.mock.lastCall ?? [];
    expect(next?.map((item) => item.id)).toEqual(['2', '3', '4']);
  });

  it('folds a crowded day behind a "more" button', async () => {
    const onMoreClick = vi.fn();
    const crowded = Array.from({ length: 8 }, (_, index) => ({
      id: `c${index}`,
      title: `Meeting ${index}`,
      start: at(`2026-03-18T1${index}:00:00`),
      end: at(`2026-03-18T1${index}:30:00`),
    }));
    render(<Calendar defaultEvents={crowded} onMoreClick={onMoreClick} />);

    await userEvent.click(screen.getByRole('button', { name: /\+\d+ more/ }));

    expect(onMoreClick).toHaveBeenCalledWith(
      expect.any(Date),
      expect.any(Array),
      expect.anything(),
    );
    expect(screen.getByText('Meeting 7')).toBeInTheDocument();
  });
});
