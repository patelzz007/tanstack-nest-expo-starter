import { Pattern as Calendar8 } from '@repo/ui/components/examples/c-calendar-8';
import { Pattern as Calendar9 } from '@repo/ui/components/examples/c-calendar-9';
import { Pattern as Calendar11 } from '@repo/ui/components/examples/c-calendar-11';
import { Pattern as Calendar12 } from '@repo/ui/components/examples/c-calendar-12';
import { Pattern as Calendar13 } from '@repo/ui/components/examples/c-calendar-13';
import { Pattern as Calendar14 } from '@repo/ui/components/examples/c-calendar-14';
import { Pattern as Calendar15 } from '@repo/ui/components/examples/c-calendar-15';
import { Pattern as Calendar16 } from '@repo/ui/components/examples/c-calendar-16';
import { Pattern as Calendar18 } from '@repo/ui/components/examples/c-calendar-18';
import { Pattern as Calendar19 } from '@repo/ui/components/examples/c-calendar-19';
import { Pattern as Calendar23 } from '@repo/ui/components/examples/c-calendar-23';
import { Pattern as Calendar24 } from '@repo/ui/components/examples/c-calendar-24';
import { Pattern as Calendar25 } from '@repo/ui/components/examples/c-calendar-25';
import { Pattern as Calendar26 } from '@repo/ui/components/examples/c-calendar-26';
import { Pattern as Calendar27 } from '@repo/ui/components/examples/c-calendar-27';
import { Pattern as Calendar28 } from '@repo/ui/components/examples/c-calendar-28';
import { Pattern as Calendar29 } from '@repo/ui/components/examples/c-calendar-29';
import { Pattern as Calendar30 } from '@repo/ui/components/examples/c-calendar-30';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import type { JSX } from 'react';

// Only the clock is faked: the popups still need real timers.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 5, 15, 12));
});

afterEach(() => {
  vi.useRealTimers();
});

function day(name: RegExp): HTMLElement {
  return screen.getByRole('button', { name });
}

function selectedDays(): string[] {
  return screen
    .queryAllByRole('gridcell', { selected: true })
    .map((cell) => cell.getAttribute('data-day') ?? '');
}

/** The month shown by the first grid, read from its accessible name. */
function shownMonth(): string | null {
  const labels = screen.getAllByRole('grid').map((grid) => grid.getAttribute('aria-label'));
  return labels.at(0) ?? null;
}

async function click(user: UserEvent, name: string): Promise<void> {
  await user.click(screen.getByRole('button', { name }));
}

async function open(user: UserEvent, trigger: RegExp): Promise<void> {
  await user.click(screen.getByRole('button', { name: trigger }));
  await screen.findByRole('dialog');
}

async function choose(user: UserEvent, combobox: RegExp, option: string): Promise<void> {
  await user.click(screen.getByRole('combobox', { name: combobox }));
  const listbox = await screen.findByRole('listbox');
  await user.click(within(listbox).getByRole('option', { name: option }));
  await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
}

describe('calendar dropdown captions', () => {
  it('moves the month and year through the styled selects', async () => {
    const user = userEvent.setup();
    render(<Calendar8 />);
    expect(shownMonth()).toBe('June 2026');

    await choose(user, /month/i, 'Mar');
    expect(shownMonth()).toBe('March 2026');

    await choose(user, /year/i, '2024');
    expect(shownMonth()).toBe('March 2024');
  });

  it('moves the year when only the year is a dropdown', async () => {
    const user = userEvent.setup();
    render(<Calendar9 />);

    await choose(user, /year/i, '2021');

    expect(shownMonth()).toBe('June 2021');
  });
});

describe('calendar jump buttons', () => {
  it('returns to the current month without moving the selection', async () => {
    const user = userEvent.setup();
    render(<Calendar11 />);
    expect(shownMonth()).toBe('May 2026');

    await click(user, 'Current month');

    expect(shownMonth()).toBe('June 2026');
    expect(selectedDays()).toEqual([]);
  });

  it('selects today', async () => {
    const user = userEvent.setup();
    render(<Calendar12 />);
    expect(selectedDays()).toEqual(['2026-05-18']);

    await click(user, 'Current today');

    expect(shownMonth()).toBe('June 2026');
    expect(selectedDays()).toEqual(['2026-06-15']);
  });
});

describe('year and month picker caption', () => {
  function caption(name: string): HTMLElement | null {
    return screen.queryByRole('button', { name });
  }

  async function pickMonth(user: UserEvent): Promise<void> {
    await click(user, 'June 2026');
    await click(user, '2028');
    await click(user, '2028');
    await click(user, '2029');
    await click(user, 'Feb');
  }

  it('walks from years to months and lands on the chosen one', async () => {
    const user = userEvent.setup();
    render(<Calendar13 />);

    await pickMonth(user);

    expect(caption('February 2029')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '2029' })).not.toBeInTheDocument();
  });

  it('forgets the chosen year when the picker is closed', async () => {
    const user = userEvent.setup();
    render(<Calendar13 />);

    await click(user, 'June 2026');
    await click(user, '2026');
    expect(screen.getByRole('button', { name: 'Jun' })).toHaveAttribute('data-active', 'true');
    await click(user, 'June 2026');
    await click(user, 'June 2026');

    expect(screen.getByRole('button', { name: '2030' })).toBeInTheDocument();
  });

  it('does the same inside a popover', async () => {
    const user = userEvent.setup();
    render(<Calendar26 />);
    await open(user, /Jun 15, 2026/);

    await pickMonth(user);
    expect(caption('February 2029')).toBeInTheDocument();

    await click(user, 'February 2029');
    await click(user, '2029');
    expect(screen.getByRole('button', { name: 'Feb' })).toHaveAttribute('data-active', 'true');
    await click(user, 'February 2029');
    await click(user, 'February 2029');
    expect(screen.getByRole('button', { name: '2030' })).toBeInTheDocument();
  });
});

describe('appointment slots', () => {
  async function bookAndMove(user: UserEvent): Promise<void> {
    await click(user, '10:30');
    expect(screen.getByRole('button', { name: '09:00' })).toBeDisabled();
    await user.click(day(/June 18th, 2026/));
    expect(screen.getByText('Thursday, 18')).toBeInTheDocument();
    // Clicking the chosen day again keeps it chosen.
    await user.click(day(/June 18th, 2026/));
    expect(screen.getByText('Thursday, 18')).toBeInTheDocument();
  }

  it('keeps the chosen day inline', async () => {
    const user = userEvent.setup();
    render(<Calendar14 />);

    await bookAndMove(user);

    expect(selectedDays()).toEqual(['2026-06-18']);
  });

  it('keeps the chosen day in a popover', async () => {
    const user = userEvent.setup();
    render(<Calendar27 />);
    await open(user, /Jun 15, 2026/);

    await bookAndMove(user);

    expect(screen.getByRole('button', { name: /Jun 18, 2026/ })).toBeInTheDocument();
  });
});

const singlePresets: [string, string, string][] = [
  ['Yesterday', 'June 2026', '2026-06-14'],
  ['Last week', 'June 2026', '2026-06-08'],
  ['Last month', 'May 2026', '2026-05-15'],
  ['Last year', 'June 2025', '2025-06-15'],
  ['Today', 'June 2026', '2026-06-15'],
];

describe('single date presets', () => {
  async function runPresets(user: UserEvent): Promise<void> {
    for (const [preset, month, selected] of singlePresets) {
      await click(user, preset);
      expect(shownMonth()).toBe(month);
      expect(selectedDays()).toEqual([selected]);
    }
    await user.click(day(/June 10th, 2026/));
    expect(selectedDays()).toEqual(['2026-06-10']);
    await user.click(day(/June 10th, 2026/));
    expect(selectedDays()).toEqual(['2026-06-10']);
  }

  it('selects and shows each preset inline', async () => {
    const user = userEvent.setup();
    render(<Calendar15 />);

    await runPresets(user);
  });

  it('selects and shows each preset in a popover', async () => {
    const user = userEvent.setup();
    render(<Calendar28 />);
    await open(user, /Jun 15, 2026/);

    await runPresets(user);

    expect(screen.getByRole('button', { name: /Jun 10, 2026/ })).toBeInTheDocument();
  });
});

const rangePresets: [string, string, string, string, number][] = [
  ['Today', 'June 2026', '2026-06-15', '2026-06-15', 1],
  ['Yesterday', 'June 2026', '2026-06-14', '2026-06-14', 1],
  ['Last 7 days', 'June 2026', '2026-06-09', '2026-06-15', 7],
  ['Month to date', 'June 2026', '2026-06-01', '2026-06-15', 15],
  ['Last month', 'May 2026', '2026-05-01', '2026-05-31', 31],
];

describe('range presets', () => {
  async function runPresets(user: UserEvent): Promise<void> {
    for (const [preset, month, from, to, length] of rangePresets) {
      await click(user, preset);
      const selected = selectedDays().filter((date) => date >= from && date <= to);
      expect(shownMonth()).toBe(month);
      expect(selected).toHaveLength(length);
    }

    // Longer ranges end today, so the grid shows their tail.
    await click(user, 'Last 30 days');
    expect(selectedDays()).toContain('2026-06-01');
    await click(user, 'Year to date');
    expect(selectedDays()).toContain('2026-06-15');
    await click(user, 'Last year');
    expect(shownMonth()).toBe('December 2025');
    expect(selectedDays()).toContain('2025-12-31');

    await click(user, 'Today');
    await user.click(day(/June 15th, 2026/));
    expect(selectedDays()).toEqual(['2026-06-15']);
    await user.click(day(/June 10th, 2026/));
    expect(selectedDays()).toHaveLength(6);
  }

  it('selects and shows each preset inline', async () => {
    const user = userEvent.setup();
    render(<Calendar16 />);

    await runPresets(user);
  });

  it('selects and shows each preset in a popover', async () => {
    const user = userEvent.setup();
    render(<Calendar29 />);
    await open(user, /Jun 09, 2026 - Jun 15, 2026/);

    await runPresets(user);

    expect(screen.getByRole('button', { name: /Jun 10, 2026 - Jun 15, 2026/ })).toBeInTheDocument();
  });
});

describe('calendar footers', () => {
  it('selects a relative preset and follows it to its month', async () => {
    const user = userEvent.setup();
    render(<Calendar18 />);

    await click(user, '2 weeks');
    expect(selectedDays()).toEqual(['2026-06-29']);

    await click(user, 'Today');
    expect(selectedDays()).toEqual(['2026-06-15']);
  });

  it('summarises the booking until the day is cleared', async () => {
    const user = userEvent.setup();
    render(<Calendar19 />);
    expect(screen.getByText(/Your meeting is booked for/)).toHaveTextContent(
      'Monday, June 15 at 10:00',
    );

    await click(user, '11:15');
    expect(screen.getByText(/Your meeting is booked for/)).toHaveTextContent('at 11:15');

    await user.click(day(/June 22nd, 2026/));
    await user.click(day(/June 22nd, 2026/));
    expect(screen.getByText('Select a date and time for your meeting.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
  });
});

describe('localised calendar', () => {
  it('switches the title and month names with the language', async () => {
    const user = userEvent.setup();
    render(<Calendar23 />);
    expect(screen.getByText('Schedule a meeting')).toBeInTheDocument();

    await choose(user, /select language/i, 'Chinese');
    expect(screen.getByText('安排会议')).toBeInTheDocument();
    expect(shownMonth()).toBe('2026年2月');

    await choose(user, /select language/i, 'English');
    expect(screen.getByText('Schedule a meeting')).toBeInTheDocument();
    expect(shownMonth()).toBe('February 2026');
  });
});

const popoverPickers: [string, () => JSX.Element, RegExp, RegExp][] = [
  ['single', Calendar24, /pick a date/i, /Saturday, June 20th, 2026/],
  ['with time', Calendar30, /June 12th, 2026/, /Saturday, June 20th, 2026/],
];

describe('popover date pickers', () => {
  it.each(popoverPickers)('writes the %s choice into the trigger', async (_, Example, name, to) => {
    const user = userEvent.setup();
    render(<Example />);
    await open(user, name);

    await user.click(day(to));

    expect(screen.getByRole('button', { name: /^June 20th, 2026/ })).toBeInTheDocument();
  });

  it.each(popoverPickers)(
    'empties the %s trigger when the day is cleared',
    async (_, Example, name, to) => {
      const user = userEvent.setup();
      render(<Example />);
      await open(user, name);

      await user.click(day(to));
      await user.click(day(to));

      expect(screen.getByRole('button', { name: /^pick a date/i })).toBeInTheDocument();
    },
  );

  it('empties the year picker trigger when the day is cleared', async () => {
    const user = userEvent.setup();
    render(<Calendar26 />);
    await open(user, /Jun 15, 2026/);

    await user.click(day(/June 15th, 2026/));

    expect(screen.getByRole('button', { name: 'Pick a date' })).toBeInTheDocument();
  });

  it('shows the start of a range, then both ends', async () => {
    const user = userEvent.setup();
    render(<Calendar25 />);
    const trigger = screen.getByRole('button', { name: /pick a date range/i });
    await user.click(trigger);
    await screen.findByRole('dialog');

    await user.click(day(/June 10th, 2026/));
    expect(trigger).toHaveTextContent('Jun 10, 2026 - Jun 10, 2026');
    await user.click(day(/June 20th, 2026/));

    expect(trigger).toHaveTextContent('Jun 10, 2026 - Jun 20, 2026');
  });
});
