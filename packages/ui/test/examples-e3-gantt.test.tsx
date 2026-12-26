import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { nth, renderExample } from './examples-e3.fixtures';

type User = ReturnType<typeof userEvent.setup>;

const DAY = 86_400_000;
const mouse = { pointerId: 1, button: 0, pointerType: 'mouse' };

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

const all = (selector: string): Element[] => [...document.querySelectorAll(selector)];

const bars = (title: string): Element[] =>
  all('[data-slot="gantt-bar"]').filter((bar) =>
    (bar.getAttribute('aria-label') ?? bar.textContent ?? '').includes(title),
  );

const barCount = (): number => all('[data-slot="gantt-bar"]').length;

function one(selector: string): Element {
  const found = document.querySelector(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);

  return found;
}

const track = (resource: string): Element =>
  one(`[data-gantt-row][data-gantt-resource="${resource}"]`);

/** jsdom has no layout: the axis and every row are 1000px wide. */
function layOut(): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.hasAttribute('data-gantt-row')) return new DOMRect(0, 100, 1000, 40);

    return new DOMRect(0, 0, 1000, 600);
  });
}

/** How many pixels one day takes on the axis that is drawn. */
function dayWidth(): number {
  const axis = one('[data-gantt-axis]');
  const span =
    Number(axis.getAttribute('data-gantt-range-end')) -
    Number(axis.getAttribute('data-gantt-range-start'));

  return 1000 / (span / DAY);
}

function moveBar(title: string, days: number): void {
  const bar = nth(bars(title), 0);
  const from = 500;
  const to = from + days * dayWidth();
  fireEvent.pointerDown(bar, { ...mouse, clientX: from, clientY: 120 });
  act(() => {
    fireEvent.pointerMove(window, { ...mouse, clientX: to, clientY: 120 });
  });
  act(() => {
    fireEvent.pointerUp(window, { ...mouse, clientX: to, clientY: 120 });
  });
}

/** Offers the hint tile on an empty row and takes it. */
function bookFromHint(resource: string, clientX = 500): void {
  fireEvent.pointerMove(track(resource), { ...mouse, clientX });
  fireEvent.click(one('[data-slot="gantt-schedule-hint-tile"]'));
}

async function flip(user: User, label: string): Promise<void> {
  const toggle = screen.getByRole('switch', { name: label });
  const before = toggle.getAttribute('aria-checked');
  await user.click(toggle);
  expect(toggle).not.toHaveAttribute('aria-checked', String(before));
}

async function choose(user: User, label: string, option: string): Promise<void> {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
  await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  expect(screen.getByRole('combobox', { name: label })).toHaveTextContent(option);
}

const text = (): string => one('[data-slot="gantt"]').textContent ?? '';

describe('c-gantt-1', () => {
  it('books an empty row once, naming the bar after the task', async () => {
    await renderExample('c-gantt-1');
    layOut();
    expect(bars('Release prep')).toHaveLength(0);

    bookFromHint('release-prep');

    expect(bars('Release prep')).toHaveLength(1);
    // The row has its schedule now, so it offers no further one.
    fireEvent.pointerMove(track('release-prep'), { ...mouse, clientX: 900 });
    fireEvent.click(track('release-prep'), { clientX: 900 });
    expect(bars('Release prep')).toHaveLength(1);
  });

  it('applies every setting and can put them back', async () => {
    const user = userEvent.setup();
    await renderExample('c-gantt-1');
    await user.click(button('Settings'));
    const tab = (name: string): Promise<void> => user.click(screen.getByRole('tab', { name }));

    for (const label of [
      'Row checkboxes',
      'Summary bars',
      'Zoom control',
      'Off-screen chips',
      'Infinite scroll',
      'Now indicator',
      'Mark off days',
    ]) {
      await flip(user, label);
    }
    expect(all('[data-slot="gantt-row-checkbox"]')).toHaveLength(0);
    expect(all('[data-slot="gantt-zoom"]')).toHaveLength(0);

    await tab('Behavior');
    for (const label of [
      'Drag to move',
      'Resize',
      'Select slot',
      'Drag to create',
      'Schedule hint',
    ]) {
      await flip(user, label);
    }

    await tab('Style');
    for (const name of ['Outside', 'Auto', 'Inside', 'Both', 'None', 'Vertical']) {
      await user.click(screen.getByRole('radio', { name }));
      expect(screen.getByRole('radio', { name })).toHaveAttribute('aria-checked', 'true');
    }

    await tab('Region');
    await choose(user, 'Language', 'Deutsch');
    expect(text()).toContain('Heute');
    await choose(user, 'Time zone', 'Tokyo');

    await user.click(button('Reset to defaults'));
    expect(screen.getByRole('combobox', { name: 'Language' })).toHaveTextContent('English');
    expect(screen.getByRole('combobox', { name: 'Time zone' })).toHaveTextContent('Browser');
    expect(all('[data-slot="gantt-row-checkbox"]').length).toBeGreaterThan(0);
    expect(text()).toContain('Today');
  });

  it.each([
    ['Français', "Aujourd'hui"],
    ['Español', 'Hoy'],
    ['日本語', '今日'],
    ['العربية', 'اليوم'],
  ])('speaks %s', async (language, today) => {
    const user = userEvent.setup();
    await renderExample('c-gantt-1');
    await user.click(button('Settings'));
    await user.click(screen.getByRole('tab', { name: 'Region' }));

    await choose(user, 'Language', language);

    expect(text()).toContain(today);
  });
});

describe('c-gantt-3', () => {
  it('schedules the backlog one initiative at a time until none is left', async () => {
    // Early in a quarter, so all three land on the part of the axis that is drawn.
    vi.setSystemTime(new Date(2026, 0, 7, 10));
    const user = userEvent.setup();
    await renderExample('c-gantt-3');
    const add = button('Add to roadmap');

    for (const title of ['Search Revamp', 'Billing v2', 'Mobile App']) {
      expect(bars(title)).toHaveLength(0);
      await user.click(add);
      expect(bars(title)).toHaveLength(1);
    }

    expect(add).toBeDisabled();
  });
});

describe('c-gantt-4', () => {
  it('adds assignments, going round the team', async () => {
    const user = userEvent.setup();
    await renderExample('c-gantt-4');
    const before = barCount();

    await user.click(button('Add assignment'));
    await user.click(button('Add assignment'));

    expect(barCount()).toBe(before + 2);
    expect(bars('Bug triage')).toHaveLength(1);
    expect(bars('Code review')).toHaveLength(1);
    expect(screen.getByText('AL')).toBeInTheDocument();
    expect(screen.getByText('Product Squad')).toBeInTheDocument();
  });
});

describe('c-gantt-5', () => {
  it('appends a new task with its owner and status', async () => {
    const user = userEvent.setup();
    await renderExample('c-gantt-5');
    expect(screen.getAllByText('Not started')).toHaveLength(2);
    expect(screen.getByText('AL')).toBeInTheDocument();

    await user.click(button('Add task'));

    expect(bars('New task 1')).toHaveLength(1);
    expect(screen.getAllByText('Not started')).toHaveLength(3);
    expect(screen.getByText('Unassigned')).toBeInTheDocument();
    expect(screen.getByText('UN')).toBeInTheDocument();
  });
});

describe('c-gantt-2', () => {
  it('moves a row to where it is dropped', async () => {
    await renderExample('c-gantt-2');
    const names = (): string[] =>
      all('[data-slot="gantt-tree-pane"] [data-gantt-row-id]').map(
        (row) => row.getAttribute('data-gantt-row-id') ?? '',
      );
    const before = names();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.getAttribute('data-slot') === 'gantt-tree-pane') {
        return new DOMRect(0, 0, 240, 2000);
      }
      const rows = all('[data-slot="gantt-row-group"][data-gantt-row-id]');
      const index = rows.indexOf(this);

      return index < 0 ? new DOMRect(0, 0, 240, 2000) : new DOMRect(0, index * 40, 240, 40);
    });
    // The second task of the first group, dragged onto the first task's place.
    const grip = nth(all('[data-slot="gantt-row-grip"]'), 2);

    fireEvent.pointerDown(grip, { ...mouse, clientY: 90 });
    act(() => {
      fireEvent.pointerMove(window, { ...mouse, clientY: 45 });
    });
    act(() => {
      fireEvent.pointerUp(window, { ...mouse, clientY: 45 });
    });

    await waitFor(() => expect(names()).not.toEqual(before));
    expect([...names()].sort()).toEqual([...before].sort());
  });
});

describe.each([
  ['c-gantt-6', 'API integration'],
  ['c-gantt-7', 'API work'],
])('%s', (name, title) => {
  it('re-times a dragged bar', async () => {
    await renderExample(name);
    layOut();
    const before = nth(bars(title), 0).getAttribute('aria-label');

    moveBar(title, 3);

    expect(nth(bars(title), 0).getAttribute('aria-label')).not.toBe(before);
  });
});

describe('c-gantt-8', () => {
  const note = (): string =>
    screen
      .getAllByRole('status')
      .map((node) => node.textContent)
      .join(' ');

  it('pushes a bar dropped on the weekend to the next working day, keeping its length', async () => {
    await renderExample('c-gantt-8');
    layOut();
    expect(note()).toContain('Drop a bar');

    // Mon 9 March plus five days is Saturday the 14th.
    moveBar('Scope review', 5);

    expect(note()).toContain('Scope review: Mon, Mar 16 to Tue, Mar 17, 2 working days');
  });

  it('counts only working days on either side of a holiday and a weekend', async () => {
    await renderExample('c-gantt-8');
    layOut();

    // Wed 11 March, four working days long, moved onto Thursday.
    moveBar('API endpoints', 1);

    expect(note()).toContain('API endpoints: Thu, Mar 12 to Wed, Mar 18, 4 working days');
  });

  it('says one day in the singular', async () => {
    await renderExample('c-gantt-8');
    layOut();

    moveBar('Release notes', 1);

    expect(note()).toContain('1 working day');
    expect(note()).not.toContain('1 working days');
  });
});
