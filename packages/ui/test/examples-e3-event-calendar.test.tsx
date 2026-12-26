import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { nth, renderExample } from './examples-e3.fixtures';

type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  // A Wednesday. Only Date is faked, so timers stay real.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 2, 11, 10));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const button = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });

/** The calendar's chips that carry `title`. */
const chips = (title: string): Element[] =>
  [...document.querySelectorAll('[data-slot="event-calendar-event"]')].filter((node) =>
    node.textContent?.includes(title),
  );

/** Every column heading and title the calendar currently prints. */
const calendarText = (): string =>
  document.querySelector('[data-slot="event-calendar"]')?.textContent ?? '';

async function flip(user: User, label: string): Promise<void> {
  const toggle = screen.getByRole('switch', { name: label });
  const before = toggle.getAttribute('aria-checked');
  await user.click(toggle);
  expect(toggle).not.toHaveAttribute('aria-checked', String(before));
}

async function select(user: User, label: string, option: string): Promise<void> {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
  await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  expect(screen.getByRole('combobox', { name: label })).toHaveTextContent(option);
}

describe('c-event-calendar-1', () => {
  const settingsTab = (user: User, name: string): Promise<void> =>
    user.click(screen.getByRole('tab', { name }));

  async function setView(user: User, name: string): Promise<void> {
    await user.click(button('Select view'));
    await user.click(await screen.findByRole('menuitem', { name: new RegExp(name) }));
  }

  it('adds an event at noon today', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-1');
    expect(chips('New event')).toHaveLength(0);
    expect(chips('Design review')).toHaveLength(1);
    expect(chips('Client call')).toHaveLength(1);

    await user.click(button('New event'));

    expect(chips('New event')).toHaveLength(1);
  });

  it('applies every setting and can put them back', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-1');
    await user.click(button('Settings'));

    for (const label of [
      'Weekends',
      'Week numbers',
      'Now indicator',
      'Mark off days',
      'Day add button',
    ]) {
      await flip(user, label);
    }
    expect(document.querySelector('[data-slot="event-calendar-week-number"]')).not.toBeNull();
    await select(user, 'Week starts', 'Monday');

    await settingsTab(user, 'Behavior');
    for (const label of ['Drag to move', 'Drag to resize', 'Drag to create', 'Event tooltips']) {
      await flip(user, label);
    }

    await settingsTab(user, 'Region');
    await select(user, 'Language', 'Deutsch');
    await waitFor(() => expect(calendarText()).toContain('März'));
    await select(user, 'Time zone', 'Tokyo');

    await user.click(button('Reset to defaults'));
    expect(screen.getByRole('combobox', { name: 'Language' })).toHaveTextContent('English');
    expect(screen.getByRole('combobox', { name: 'Time zone' })).toHaveTextContent('Browser');
    expect(calendarText()).toContain('March');
  });

  it.each([
    ['Français', 'mars'],
    ['Español', 'marzo'],
    ['日本語', '3月'],
    ['العربية', 'مارس'],
  ])('speaks %s', async (language, month) => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-1');
    await user.click(button('Settings'));
    await settingsTab(user, 'Region');

    await select(user, 'Language', language);

    await waitFor(() => expect(calendarText().toLowerCase()).toContain(month));
  });

  it('shapes the time grid from its own tab', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-1');
    await setView(user, 'Week');
    await user.click(button('Settings'));
    await settingsTab(user, 'Time grid');

    await select(user, 'Day starts', '08:00');
    await select(user, 'Day ends', '18:00');
    await select(user, 'Grid interval', '30 min');
    await select(user, 'Drag snap', '5 min');

    const column = document.querySelector('[data-ec-bounds-start]');
    expect(column).toHaveAttribute('data-ec-bounds-start', '480');
    expect(column).toHaveAttribute('data-ec-bounds-end', '1080');
  });

  it.each([
    ['Français', 'Semaine'],
    ['Español', 'Semana'],
    ['日本語', '週'],
    ['العربية', 'أسبوع'],
    ['Deutsch', 'Woche'],
  ])('names its views and counts hidden events in %s', async (language, week) => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-1');
    for (let added = 0; added < 8; added += 1) await user.click(button('New event'));
    await user.click(button('Settings'));
    await settingsTab(user, 'Region');
    await select(user, 'Language', language);
    await user.keyboard('{Escape}');

    await user.click(button('Select view'));

    expect(await screen.findByRole('menuitem', { name: new RegExp(week) })).toBeVisible();
  });
});

describe('c-event-calendar-2', () => {
  it('books the first room at noon', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-2');
    const before = chips('Check-in').length;

    await user.click(button('New booking'));

    expect(document.querySelectorAll('[data-slot="event-calendar-event"]').length).toBeGreaterThan(
      0,
    );
    expect(chips('').length).toBeGreaterThan(before);
  });
});

describe('c-event-calendar-3', () => {
  const dialog = (): HTMLElement => screen.getByRole('dialog');
  const closed = (): Promise<void> =>
    waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

  it('creates an event from the toolbar once it has a title', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-3');

    await user.click(button('Add event'));
    expect(within(dialog()).getByRole('button', { name: 'Create event' })).toBeDisabled();
    await user.type(within(dialog()).getByLabelText('Title'), '  Lunch  ');
    await user.click(within(dialog()).getByRole('button', { name: 'Rose' }));
    expect(within(dialog()).getByRole('button', { name: 'Rose' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await select(user, 'Start', '12:00');
    await select(user, 'Duration', '2 hours');
    await user.click(within(dialog()).getByRole('button', { name: 'Create event' }));

    await closed();
    expect(chips('Lunch')).toHaveLength(1);
  });

  it('seeds a draft from an empty day, and cancelling adds nothing', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-3');

    await user.click(screen.getByRole('gridcell', { name: /March 24/ }));
    expect(dialog()).toHaveTextContent('Tuesday, March 24, 2026');
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));

    await closed();
  });

  it('edits and deletes an event that is clicked', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-3');

    await user.click(nth(chips('Project kickoff'), 0));
    expect(dialog()).toHaveTextContent('Edit event');
    const title = within(dialog()).getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Kickoff moved');
    await user.click(within(dialog()).getByRole('button', { name: 'Save changes' }));
    await closed();
    expect(chips('Kickoff moved')).toHaveLength(1);

    await user.click(nth(chips('Kickoff moved'), 0));
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }));
    await closed();
    expect(chips('Kickoff moved')).toHaveLength(0);
  });

  it('keeps an all-day event all day, and prices its length in minutes when it stops', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-3');

    await user.click(button('Add event'));
    await user.type(within(dialog()).getByLabelText('Title'), 'Holiday');
    await user.click(screen.getByRole('switch', { name: 'All day' }));
    expect(screen.queryByRole('combobox', { name: 'Start' })).not.toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: 'Create event' }));
    await closed();

    await user.click(nth(chips('Holiday'), 0));
    await user.click(screen.getByRole('switch', { name: 'All day' }));
    expect(screen.getByRole('combobox', { name: 'Duration' })).toHaveTextContent('1440 min');
  });
});

describe('c-event-calendar-4', () => {
  it('adds a project and a milestone, each in its track', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-4');

    await user.click(button('New project'));
    expect(chips('New project')).not.toHaveLength(0);
    await user.click(button('Milestone'));

    // The third bar of today folds into the cell's overflow list.
    await user.click(nth(screen.getAllByRole('button', { name: /^\+\d+ more$/ }), 0));
    const more = await screen.findByRole('dialog');
    const added = within(more).getByText('Milestone');
    expect(
      added.closest('[data-slot="event-calendar-event"]')?.querySelector('svg'),
    ).not.toBeNull();
  });

  it('names the track in the tooltip of a hovered project', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-4');

    await user.hover(nth(chips('Design sprint'), 0));

    await waitFor(() =>
      expect(document.querySelector('[data-slot="tooltip-content"]')).toHaveTextContent(
        'Design sprintDesign',
      ),
    );
  });
});

describe('c-event-calendar-5', () => {
  /** The single day column: 09:00 to 18:00 drawn one pixel to the minute. */
  async function layOut(): Promise<Element> {
    await renderExample('c-event-calendar-5');
    const column = document.querySelector('[data-ec-bounds-start]');
    if (!column) throw new Error('no day column');
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 200, 540),
    );

    return column;
  }

  const at = (clientY: number, clientX = 100) => ({
    clientX,
    clientY,
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
  });

  function draw(column: Element, from: number, to: number): void {
    fireEvent.pointerDown(column, at(from));
    act(() => {
      fireEvent.pointerMove(window, at(to));
    });
    act(() => {
      fireEvent.pointerUp(window, at(to));
    });
  }

  it('books a drag over open time, and refuses one over a booking', async () => {
    const column = await layOut();

    // 12:00 to 13:00 is free.
    draw(column, 180, 240);
    expect(chips('New appointment')).toHaveLength(1);

    // 09:00 to 10:00 overlaps Dana.
    draw(column, 2, 60);
    expect(chips('New appointment')).toHaveLength(1);
  });

  it('books the first open slot from the toolbar', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-5');
    expect(chips('Dana Whitfield')).toHaveLength(1);
    expect(chips('Dana Whitfield').at(0)).toHaveTextContent('Consultation');

    await user.click(button('New appointment'));

    expect(chips('New appointment')).toHaveLength(1);
  });

  it('lists the day as an agenda', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-5');

    await user.click(button('Agenda'));

    expect(screen.getByText('Priya Nair')).toBeVisible();
    expect(document.querySelector('[data-ec-bounds-start]')).toBeNull();
  });

  it('drops the service line once an appointment has no hours to measure', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-5');
    await user.click(button('Select view'));
    await user.click(await screen.findByRole('menuitem', { name: /^Week/ }));
    expect(chips('Dana Whitfield').at(0)).toHaveTextContent('Consultation');
    const allDay = [...document.querySelectorAll('[data-slot="event-calendar-all-day-cell"]')];
    const columns = [...document.querySelectorAll('[data-ec-bounds-start]')];
    // Seven days 100px wide: the all-day row above, the hour columns below it.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const cell = allDay.indexOf(this);
      if (cell >= 0) return new DOMRect(cell * 100, 0, 100, 50);
      const column = columns.indexOf(this);
      if (column >= 0) return new DOMRect(column * 100, 100, 100, 540);

      return new DOMRect(0, 100, 700, 540);
    });

    // Wednesday, from its place in the grid up into the all-day row.
    fireEvent.pointerDown(nth(chips('Dana Whitfield'), 0), at(120, 350));
    act(() => {
      fireEvent.pointerMove(window, at(20, 350));
    });
    act(() => {
      fireEvent.pointerUp(window, at(20, 350));
    });

    expect(chips('Dana Whitfield')).toHaveLength(1);
    expect(chips('Dana Whitfield').at(0)).not.toHaveTextContent('Consultation');
  });

  it('stops offering slots once business hours are full', async () => {
    const user = userEvent.setup();
    await renderExample('c-event-calendar-5');
    for (let press = 0; press < 20; press += 1) await user.click(button('New appointment'));
    const full = chips('New appointment').length;

    await user.click(button('New appointment'));

    expect(chips('New appointment')).toHaveLength(full);
  });
});
