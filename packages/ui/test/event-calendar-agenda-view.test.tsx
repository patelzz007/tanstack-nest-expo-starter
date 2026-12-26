import {
  EventCalendar,
  useEventCalendar,
  type EventCalendarInstance,
  type EventCalendarProps,
} from '@repo/ui/components/event-calendar/event-calendar';
import { EventCalendarAgendaView } from '@repo/ui/components/event-calendar/event-calendar-agenda-view';
import type { CalendarEvent } from '@repo/ui/components/event-calendar/event-calendar-types';
import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

const at = (iso: string): Date => new Date(`${iso}Z`);

const events: CalendarEvent[] = [
  { id: '1', title: 'Standup', start: at('2026-03-18T09:00:00'), end: at('2026-03-18T10:00:00') },
  {
    id: '2',
    title: 'Offsite',
    start: at('2026-03-18T00:00:00'),
    end: at('2026-03-19T00:00:00'),
    allDay: true,
  },
  { id: '3', title: 'Retro', start: at('2026-03-20T15:00:00'), end: at('2026-03-20T16:00:00') },
];

function Probe({
  onInstance,
}: {
  onInstance: (instance: EventCalendarInstance<object>) => void;
}): null {
  onInstance(useEventCalendar());
  return null;
}

function setup(props: EventCalendarProps = {}) {
  const captured: EventCalendarInstance<object>[] = [];
  render(
    <EventCalendar
      timeZone="UTC"
      defaultDate={at('2026-03-18T12:00:00')}
      defaultView="agenda"
      defaultEvents={events}
      {...props}
    >
      <Probe onInstance={(instance) => captured.push(instance)} />
      <EventCalendarAgendaView />
    </EventCalendar>,
  );
  const instance = captured.at(-1);
  if (!instance) throw new Error('no calendar instance');
  return instance;
}

const days = (): (string | null)[] =>
  [...document.querySelectorAll('[data-slot=event-calendar-agenda-day]')].map((day) =>
    day.getAttribute('aria-label'),
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at('2026-03-18T12:00:00'));
});

afterEach(() => vi.useRealTimers());

describe('EventCalendarAgendaView', () => {
  it('lists only the days with events, counted, with all-day events first', () => {
    setup();

    expect(days()).toEqual([
      'Wednesday, March 18, 2026, 2 events',
      'Friday, March 20, 2026, 1 event',
    ]);
    expect(screen.getAllByRole('button').map((row) => row.getAttribute('aria-label'))).toEqual([
      'Offsite, All day',
      'Standup, 9:00 AM - 10:00 AM',
      'Retro, 3:00 PM - 4:00 PM',
    ]);
    expect(screen.getByRole('group', { name: /Mar 18/ })).toHaveAttribute('data-view', 'agenda');
  });

  it('highlights today only', () => {
    setup();
    const [today, later] = screen.getAllByRole('heading', { level: 3 });

    expect(today?.parentElement).toHaveAttribute('data-today', 'true');
    expect(later?.parentElement).not.toHaveAttribute('data-today');
    expect(screen.getByText('Wednesday')).toHaveClass('text-primary');
    expect(screen.getByText('Friday')).not.toHaveClass('text-primary');
  });

  it('follows navigation and event edits', () => {
    const instance = setup();

    act(() => instance.api.updateEvent('3', { title: 'Retrospective' }));
    expect(screen.getByRole('button', { name: /^Retrospective/ })).toBeInTheDocument();
    act(() => instance.api.select({ eventKeys: [] }));
    act(() => instance.api.goTo(at('2026-03-20T12:00:00')));
    expect(days()).toEqual(['Friday, March 20, 2026, 1 event']);
  });

  it('keeps the header clear of the custom scrollbar, not the native one', () => {
    const custom = render(
      <EventCalendar timeZone="UTC" date={at('2026-03-18T12:00:00')} events={events}>
        <EventCalendarAgendaView />
      </EventCalendar>,
    );
    expect(screen.getAllByRole('heading').at(0)).toHaveClass('me-2.5');
    custom.unmount();

    setup({ scrollbars: 'native' });
    expect(screen.getAllByRole('heading').at(0)).not.toHaveClass('me-2.5');
    expect(document.querySelector('[data-ec-native-scroll]')).not.toBeNull();
  });

  it('shows the default empty message or a custom one', () => {
    setup({ defaultEvents: [] });
    expect(screen.getByText('No events')).toBeInTheDocument();

    setup({ defaultEvents: [], renderNoEvents: () => 'nothing planned' });
    expect(screen.getByText('nothing planned')).toBeInTheDocument();
  });

  it('marks no day as today on the server', () => {
    const html = renderToString(
      <EventCalendar timeZone="UTC" date={at('2026-03-18T12:00:00')} events={events}>
        <EventCalendarAgendaView />
      </EventCalendar>,
    );

    expect(html).not.toContain('data-today');
  });
});
