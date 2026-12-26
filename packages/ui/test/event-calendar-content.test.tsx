import {
  EventCalendar,
  type EventCalendarProps,
} from '@repo/ui/components/event-calendar/event-calendar';
import {
  EventCalendarContent,
  type EventCalendarContentProps,
} from '@repo/ui/components/event-calendar/event-calendar-content';
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

// "Today" must not depend on the day the suite runs. Only Date is faked, so timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const date = new Date('2026-03-18T12:00:00Z');

const tree = (content: EventCalendarContentProps = {}, props: EventCalendarProps = {}) => (
  <EventCalendar timeZone="UTC" defaultDate={date} {...props}>
    <EventCalendarContent {...content} />
  </EventCalendar>
);

const root = (): Element | null => document.querySelector('[data-slot=event-calendar-content]');

describe('EventCalendarContent', () => {
  it('renders the active view and reports it', () => {
    render(tree());

    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeInTheDocument();
    expect(root()).toHaveAttribute('data-view', 'month');
    expect(root()).not.toHaveAttribute('data-loading');
  });

  it('swaps a view from the root config or the prop, ignoring an undefined override', () => {
    const Root = () => <p>from root</p>;
    const Own = () => <p>from prop</p>;

    const first = render(tree({}, { components: { month: Root } }));
    expect(screen.getByText('from root')).toBeInTheDocument();
    first.unmount();

    const second = render(tree({ components: { month: Own } }, { components: { month: Root } }));
    expect(screen.getByText('from prop')).toBeInTheDocument();
    second.unmount();

    render(tree({ components: { month: undefined } }));
    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  it('lets children replace the switchboard and marks loading', () => {
    render(tree({ children: <p>mine</p>, className: 'extra' }, { loading: true }));

    expect(screen.getByText('mine')).toBeInTheDocument();
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(root()).toHaveAttribute('data-loading', 'true');
    expect(root()).toHaveClass('extra');
  });

  it('renders no view while the date is pending on the server', () => {
    const html = renderToString(
      <EventCalendar timeZone="UTC">
        <EventCalendarContent />
      </EventCalendar>,
    );

    expect(html).toContain('event-calendar-content');
    expect(html).not.toContain('event-calendar-month-view');
  });
});
