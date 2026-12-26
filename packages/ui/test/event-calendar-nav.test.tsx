import {
  EventCalendar,
  type EventCalendarProps,
} from '@repo/ui/components/event-calendar/event-calendar';
import {
  EventCalendarDatePicker,
  EventCalendarNav,
  EventCalendarNavNext,
  EventCalendarNavPrev,
  EventCalendarNavToday,
  EventCalendarTitle,
  EventCalendarToolbar,
  EventCalendarViewSwitcher,
} from '@repo/ui/components/event-calendar/event-calendar-nav';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';

// "Today" must not depend on the day the suite runs. Only Date is faked, so timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const at = (iso: string): Date => new Date(`${iso}Z`);

const Calendar = (props: EventCalendarProps): React.JSX.Element => (
  <EventCalendar timeZone="UTC" defaultDate={at('2026-03-18T12:00:00')} {...props} />
);

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const press = (name: string | RegExp): Promise<void> => userEvent.click(button(name));
const slot = (name: string): Element | null => document.querySelector(`[data-slot=${name}]`);
const tooltipText = (): string | null | undefined =>
  document.querySelector('[data-slot=tooltip-content]')?.textContent;

describe('EventCalendarNav', () => {
  it('composes today, the switcher, paging and the title', () => {
    render(
      <Calendar stickyNav>
        <EventCalendarNav />
      </Calendar>,
    );

    expect(button('Today')).toBeInTheDocument();
    expect(button('Select view')).toHaveTextContent('Month');
    expect(screen.getByText('March 2026')).toHaveAttribute('aria-live', 'polite');
    expect(slot('event-calendar-nav')).toHaveClass('sticky');
  });

  it('drops the switcher on request and yields the layout to children', () => {
    const { rerender } = render(
      <Calendar>
        <EventCalendarNav showViewSwitcher={false} />
      </Calendar>,
    );
    expect(screen.queryByRole('button', { name: 'Select view' })).not.toBeInTheDocument();

    rerender(
      <Calendar>
        <EventCalendarNav>own layout</EventCalendarNav>
      </Calendar>,
    );
    expect(slot('event-calendar-nav')).toHaveTextContent('own layout');
    expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument();
  });

  it('keeps consumer toolbar content and classes', () => {
    render(
      <Calendar classNames={{ toolbar: 'cfg-hook' }}>
        <EventCalendarToolbar className="own-hook">
          <span>Filters</span>
        </EventCalendarToolbar>
      </Calendar>,
    );

    expect(slot('event-calendar-toolbar')).toHaveClass('cfg-hook', 'own-hook');
    expect(slot('event-calendar-toolbar')).toHaveTextContent('Filters');
  });

  it('lets the title be reformatted, falling back when the formatter returns nothing', () => {
    render(
      <Calendar>
        <EventCalendarTitle format={({ title }) => `Period: ${title}`} />
        <EventCalendarTitle format={() => undefined} />
      </Calendar>,
    );

    expect(screen.getByText('Period: March 2026')).toBeInTheDocument();
    expect(screen.getByText('March 2026')).toBeInTheDocument();
  });
});

describe('server rendering', () => {
  it('reads no clock: the title is blank and today is not marked', () => {
    const html = renderToString(
      <Calendar>
        <EventCalendarNav />
      </Calendar>,
    );
    const page = new DOMParser().parseFromString(html, 'text/html');

    expect(page.querySelector('[data-slot=event-calendar-title]')?.textContent).toBe('');
    expect(
      page.querySelector('[data-slot=event-calendar-nav-today]')?.hasAttribute('data-active'),
    ).toBe(false);
  });
});

describe('nav buttons', () => {
  it('jumps to today and marks the button while today is on screen', async () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    render(
      <Calendar defaultDate={at('2001-01-15T12:00:00')} onDateChange={onDateChange}>
        <EventCalendarNavToday />
      </Calendar>,
    );
    expect(button('Today')).not.toHaveAttribute('data-active');

    await press('Today');

    expect(button('Today')).toHaveAttribute('data-active', 'true');
    expect(onDateChange).toHaveBeenCalledTimes(1);
  });

  it('hints today with the current date, and each arrow with its label', async () => {
    render(
      <Calendar navTooltips={{ delay: 0, side: 'bottom', closeDelay: 0, timeout: 0 }}>
        <EventCalendarNavToday />
        <EventCalendarNavPrev />
        <EventCalendarNavNext />
      </Calendar>,
    );

    await userEvent.hover(button('Today'));
    await waitFor(() => expect(tooltipText()).toContain(String(new Date().getUTCFullYear())));
    await userEvent.unhover(button('Today'));
    await userEvent.hover(button('Previous'));
    await waitFor(() => expect(tooltipText()).toBe('Previous'));
    await userEvent.unhover(button('Previous'));
    await userEvent.hover(button('Next'));
    await waitFor(() => expect(tooltipText()).toBe('Next'));
  });

  it('accepts replacement content, hints and sizes', async () => {
    render(
      <Calendar
        navButtonSize="default"
        classNames={{ navButton: 'nav-btn' }}
        navTooltips={{ delay: 0 }}
      >
        <EventCalendarNavToday tooltip="Jump">Now</EventCalendarNavToday>
        <EventCalendarNavPrev tooltip="Earlier">back</EventCalendarNavPrev>
        <EventCalendarNavNext tooltip="Later">forward</EventCalendarNavNext>
      </Calendar>,
    );

    expect(button('Previous')).toHaveTextContent('back');
    expect(button('Previous')).toHaveClass('size-8', 'nav-btn');
    expect(button('Next')).toHaveTextContent('forward');
    await userEvent.hover(button('Now'));
    await waitFor(() => expect(tooltipText()).toBe('Jump'));
  });

  it('shows no hint when disabled per button or for the whole calendar', async () => {
    const { rerender } = render(
      <Calendar>
        <EventCalendarNavNext tooltip={null} />
      </Calendar>,
    );
    await userEvent.hover(button('Next'));
    expect(slot('tooltip-trigger')).toBeNull();

    rerender(
      <Calendar navTooltips={false}>
        <EventCalendarNavPrev />
      </Calendar>,
    );
    expect(slot('tooltip-trigger')).toBeNull();
  });
});

describe('EventCalendarViewSwitcher', () => {
  const open = async (): Promise<void> => {
    await press('Select view');
    await screen.findByRole('menu');
  };

  it('offers every view with its shortcut and marks the current one', async () => {
    const onViewChange = vi.fn<(view: string) => void>();
    render(
      <Calendar dayCountPresets={[2, 4]} onViewChange={onViewChange}>
        <EventCalendarViewSwitcher />
      </Calendar>,
    );
    await open();

    expect(screen.getByRole('menuitem', { name: /Month/ })).toHaveAttribute('data-active');
    expect(screen.getByRole('menuitem', { name: /Week/ })).toHaveTextContent('WeekW');
    await userEvent.click(screen.getByRole('menuitem', { name: /4 days/ }));

    expect(onViewChange).toHaveBeenCalledWith('days');
    expect(button('Select view')).toHaveTextContent('4 days');
    await open();
    expect(screen.getByRole('menuitem', { name: /4 days/ })).toHaveAttribute('data-active');
    expect(screen.getByRole('menuitem', { name: /2 days/ })).not.toHaveAttribute('data-active');
    await userEvent.click(screen.getByRole('menuitem', { name: /Agenda/ }));
    expect(button('Select view')).toHaveTextContent('Agenda');
  });

  it('hides the shortcut hints when shortcuts are off, and accepts its own trigger text', async () => {
    render(
      <Calendar enableShortcuts={false}>
        <EventCalendarViewSwitcher>Views</EventCalendarViewSwitcher>
      </Calendar>,
    );
    expect(button('Select view')).toHaveTextContent('Views');
    await open();

    expect(slot('event-calendar-view-shortcut')).toBeNull();
  });

  it('hints the switcher with its label by default', async () => {
    render(
      <Calendar navTooltips={{ delay: 0 }}>
        <EventCalendarViewSwitcher />
      </Calendar>,
    );

    await userEvent.hover(button('Select view'));

    await waitFor(() => expect(tooltipText()).toBe('Select view'));
  });

  it('shows a custom hint on hover, but none for focus, null or disabled hints', async () => {
    const { rerender } = render(
      <Calendar navTooltips={{ delay: 0 }}>
        <EventCalendarViewSwitcher tooltip="Change layout" />
      </Calendar>,
    );
    button('Select view').focus();
    expect(screen.queryByText('Change layout')).not.toBeInTheDocument();
    await userEvent.hover(button('Select view'));
    expect(await screen.findByText('Change layout')).toBeInTheDocument();
    await userEvent.unhover(button('Select view'));
    await waitFor(() => expect(screen.queryByText('Change layout')).not.toBeInTheDocument());

    rerender(
      <Calendar navTooltips={{ delay: 0 }}>
        <EventCalendarViewSwitcher tooltip={null} />
      </Calendar>,
    );
    await userEvent.hover(button('Select view'));
    expect(tooltipText()).toBeUndefined();
    await userEvent.unhover(button('Select view'));

    rerender(
      <Calendar navTooltips={false}>
        <EventCalendarViewSwitcher />
      </Calendar>,
    );
    await userEvent.hover(button('Select view'));
    expect(tooltipText()).toBeUndefined();
  });
});

describe('EventCalendarDatePicker', () => {
  const openPicker = async (): Promise<void> => {
    await press('Go to date');
    await screen.findByRole('grid');
  };

  it('selects a single date in the month view and jumps to a clicked day', async () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    render(
      <Calendar onDateChange={onDateChange}>
        <EventCalendarDatePicker />
      </Calendar>,
    );
    expect(button('Go to date')).toHaveAttribute('data-mode', 'single');
    await openPicker();

    await press(/March 19th/);

    expect(onDateChange).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('grid')).not.toBeInTheDocument());
  });

  it('stays put when the selected day is clicked again', async () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    render(
      <Calendar onDateChange={onDateChange}>
        <EventCalendarDatePicker />
      </Calendar>,
    );
    await openPicker();

    await press(/March 18th/);

    expect(onDateChange).not.toHaveBeenCalled();
    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  it('highlights the whole period in range views', async () => {
    const onDateChange = vi.fn<(date: Date) => void>();
    render(
      <Calendar defaultView="week" onDateChange={onDateChange}>
        <EventCalendarDatePicker tooltip="Pick">when</EventCalendarDatePicker>
      </Calendar>,
    );
    expect(button('Go to date')).toHaveAttribute('data-mode', 'range');
    expect(button('Go to date')).toHaveTextContent('when');
    await openPicker();

    expect(document.querySelectorAll('[aria-selected=true]')).toHaveLength(7);
    await press(/March 25th/);
    expect(onDateChange).toHaveBeenCalledTimes(1);
  });

  it('lets the mode be forced', () => {
    render(
      <Calendar defaultView="week">
        <EventCalendarDatePicker mode="single" />
      </Calendar>,
    );

    expect(button('Go to date')).toHaveAttribute('data-mode', 'single');
  });
});
