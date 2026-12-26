import { Pattern as DataGrid27 } from '@repo/ui/components/examples/c-data-grid-27';
import { Pattern as DataGrid28 } from '@repo/ui/components/examples/c-data-grid-28';
import { Pattern as DataGrid32 } from '@repo/ui/components/examples/c-data-grid-32';
import { Pattern as DataGrid34 } from '@repo/ui/components/examples/c-data-grid-34';
import { TooltipProvider } from '@repo/ui/components/tooltip';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import type { JSX } from 'react';

function show(Grid: () => JSX.Element): ReturnType<typeof render> {
  return render(
    <TooltipProvider>
      <Grid />
    </TooltipProvider>,
  );
}

function button(name: string | RegExp): HTMLElement {
  return screen.getByRole('button', { name });
}

/** The text of every body row, in order. */
function rows(): string[] {
  return screen
    .getAllByRole('row')
    .filter((row) => row.closest('tbody') !== null && row.getAttribute('aria-hidden') !== 'true')
    .map((row) => row.textContent);
}

/** jsdom has no layout: rows are 50 high in a 500 by 3000 viewport. */
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.tagName === 'TR' ? 50 : 500;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(3000);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(500);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(3000);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function headerMenu(user: UserEvent, column: string | RegExp, entry: string): Promise<void> {
  await user.click(button(column));
  await user.click(await screen.findByRole('menuitem', { name: entry }));
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
}

describe('virtualized directory', () => {
  it('renders a window of people and sorts them', async () => {
    const user = userEvent.setup();
    show(DataGrid27);
    const before = rows();
    expect(before.length).toBeGreaterThan(0);
    expect(before.length).toBeLessThan(100);

    await user.click(button('User'));

    await waitFor(() => expect(rows()).not.toEqual(before));
    for (const column of ['Department', 'Status', 'Balance', '#']) {
      expect(screen.getByRole('columnheader', { name: new RegExp(column) })).toBeInTheDocument();
    }
  });
});

describe('infinite directory', () => {
  /** Scrolls the surrounding scroll area past the last loaded row. */
  function scrollToEnd(container: HTMLElement): void {
    const element = container.querySelector('[data-slot="scroll-area-viewport"]');
    if (element === null) throw new Error('no scroll area');
    element.scrollTop = 600;
    fireEvent.scroll(element);
  }

  function loaded(): string {
    return screen.getByText(/^\d+ \/ \d+$/).textContent;
  }

  it('fetches another page at the end and starts over', () => {
    vi.useFakeTimers();
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(8000);
    const { container } = show(DataGrid28);
    const initial = loaded();

    scrollToEnd(container);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(loaded()).not.toBe(initial);
    fireEvent.click(button(/start over/i));

    expect(loaded()).toBe(initial);
  });

  it('drops the pending page when it starts over', () => {
    vi.useFakeTimers();
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(8000);
    const { container, unmount } = show(DataGrid28);
    const initial = loaded();

    scrollToEnd(container);
    const pending = vi.getTimerCount();
    fireEvent.click(button(/start over/i));
    expect(vi.getTimerCount()).toBeLessThan(pending);
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(loaded()).toBe(initial);
    unmount();
  });
});

describe('performance matrix', () => {
  it('steps through the metric columns and back', async () => {
    const user = userEvent.setup();
    show(DataGrid32);
    expect(screen.getByText('Metric 01 of 36')).toBeInTheDocument();

    await user.click(button('Show next metric columns'));
    expect(screen.getByText('Metric 09 of 36')).toBeInTheDocument();
    await user.click(button('Show previous metric columns'));

    expect(screen.getByText('Metric 01 of 36')).toBeInTheDocument();
    expect(button('Show previous metric columns')).toBeDisabled();
  });

  it('sorts by member and by metric, and pins a metric', async () => {
    const user = userEvent.setup();
    show(DataGrid32);
    const before = rows();

    await headerMenu(user, /^Team member/, 'Desc');
    const byName = rows();
    expect(byName).not.toEqual(before);
    await headerMenu(user, /^Metric 01/, 'Desc');
    expect(rows()).not.toEqual(byName);
    await headerMenu(user, /^Metric 01/, 'Pin to left');

    expect(screen.getByRole('columnheader', { name: /Metric 01/ })).toHaveAttribute(
      'data-pinned',
      'start',
    );
  });
});

describe('server paged users', () => {
  /** The first user on screen. */
  function first(): string {
    return rows().slice(0, 1).join('');
  }

  function total(): string {
    return within(screen.getByText('Users')).getByText(/^\d+$/).textContent;
  }

  /** The server answers after a delay, and typing is debounced first. */
  async function shows(check: () => void): Promise<void> {
    await waitFor(check, { timeout: 3000 });
  }

  async function start(): Promise<UserEvent> {
    show(DataGrid34);
    await shows(() => expect(first()).toContain('@company.com'));
    return userEvent.setup();
  }

  async function chooseStatus(user: UserEvent, option: string): Promise<void> {
    await user.click(screen.getByRole('combobox', { name: 'Filter by status' }));
    await user.click(await screen.findByRole('option', { name: option }));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  }

  async function nextPage(user: UserEvent): Promise<void> {
    await user.click(button('Go to next page'));
    await shows(() => expect(first()).toContain('6@company.com'));
  }

  it('searches on the server from the first page, then clears', async () => {
    const user = await start();
    expect(total()).toBe('487');
    await nextPage(user);

    await user.type(screen.getByRole('textbox', { name: 'Search users' }), 'sarah');
    await shows(() => expect(total()).toBe('49'));
    await shows(() => expect(first()).toContain('sarah.chen2@company.com'));
    await user.click(button('Clear'));
    await shows(() => expect(total()).toBe('487'));

    await shows(() => expect(first()).toContain('alex.johnson1@company.com'));
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
  });

  it('filters by status from any page', async () => {
    const user = await start();
    await nextPage(user);

    await chooseStatus(user, 'Pending');
    await shows(() => expect(total()).toBe('162'));
    await shows(() => expect(first()).toContain('michael.rodriguez3@company.com'));
    await chooseStatus(user, 'All statuses');

    await shows(() => expect(total()).toBe('487'));
  });

  it('ignores the answer to a query that was replaced', async () => {
    const user = await start();

    await chooseStatus(user, 'Pending');
    await chooseStatus(user, 'Inactive');
    await shows(() => expect(total()).toBe('162'));
    await shows(() => expect(first()).toContain('Inactive'));

    expect(screen.getByRole('table')).not.toHaveTextContent('Pending');
  });

  it('sorts text and balances on the server', async () => {
    const user = await start();

    await user.click(button('Balance'));
    await shows(() => expect(first()).toContain('$1,0'));
    await user.click(button('Balance'));
    await shows(() => expect(first()).toContain('$9,9'));
    await user.click(button('Company'));

    await shows(() => expect(first()).toContain('Apple'));
  });
});
