import { Pattern as DataGrid8 } from '@repo/ui/components/examples/c-data-grid-8';
import { Pattern as DataGrid9 } from '@repo/ui/components/examples/c-data-grid-9';
import { Pattern as DataGrid13 } from '@repo/ui/components/examples/c-data-grid-13';
import { Pattern as DataGrid14 } from '@repo/ui/components/examples/c-data-grid-14';
import { Pattern as DataGrid21 } from '@repo/ui/components/examples/c-data-grid-21';
import { Pattern as DataGrid22 } from '@repo/ui/components/examples/c-data-grid-22';
import { Pattern as DataGrid23 } from '@repo/ui/components/examples/c-data-grid-23';
import { Pattern as DataGrid24 } from '@repo/ui/components/examples/c-data-grid-24';
import { Pattern as DataGrid25 } from '@repo/ui/components/examples/c-data-grid-25';
import { Pattern as DataGrid26 } from '@repo/ui/components/examples/c-data-grid-26';
import { Pattern as DataGrid29 } from '@repo/ui/components/examples/c-data-grid-29';
import { Pattern as DataGrid33 } from '@repo/ui/components/examples/c-data-grid-33';
import { TooltipProvider } from '@repo/ui/components/tooltip';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import type { JSX } from 'react';

type Example = () => JSX.Element;

function show(Grid: Example): void {
  render(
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
    .filter((row) => row.closest('tbody') !== null)
    .map((row) => row.textContent);
}

function headers(): string[] {
  return screen.getAllByRole('columnheader').map((header) => header.textContent);
}

/** Opens the menu of the first row and picks one entry. */
async function rowAction(user: UserEvent, entry: string): Promise<void> {
  for (const trigger of screen.getAllByRole('button', { name: 'Row actions' }).slice(0, 1)) {
    await user.click(trigger);
  }
  await user.click(await screen.findByRole('menuitem', { name: entry }));
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('expandable rows', () => {
  it('shows the details of a row until it is collapsed', async () => {
    const user = userEvent.setup();
    show(DataGrid8);
    const before = rows().length;

    for (const toggle of screen.getAllByRole('button', { name: 'Expand row' }).slice(0, 1)) {
      await user.click(toggle);
    }
    expect(rows()).toHaveLength(before + 1);
    await user.click(button('Collapse row'));

    expect(rows()).toHaveLength(before);
  });

  it('opens the order items in a sub table from either toggle', async () => {
    const user = userEvent.setup();
    show(DataGrid9);
    expect(screen.getAllByRole('table')).toHaveLength(1);

    for (const toggle of screen.getAllByText(/^\d+ items?$/).slice(0, 1)) {
      await user.click(toggle);
    }
    expect(screen.getAllByRole('table')).toHaveLength(2);
    expect(screen.getByRole('columnheader', { name: /Qty/ })).toBeInTheDocument();
    for (const header of ['Product', 'Category', 'Price', 'Qty']) {
      expect(screen.getByRole('columnheader', { name: new RegExp(header) })).toBeInTheDocument();
    }
    await user.click(button('Collapse order items'));

    expect(screen.getAllByRole('table')).toHaveLength(1);
  });
});

/** jsdom has no layout: rows stack 50 apart and cells sit 100 apart. */
function stubLayout(): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const row = this.closest('tr');
    const cell = this.closest('th, td');
    const x = cell?.parentElement ? [...cell.parentElement.children].indexOf(cell) * 100 : 0;
    const y = row?.parentElement ? [...row.parentElement.children].indexOf(row) * 50 : 0;
    // The dragged copy of a row starts over the row it was lifted from.
    if (!row && this.matches('table[aria-hidden], div:has(> table[aria-hidden])'))
      return new DOMRect(0, 50, 300, 40);
    const top = row && !row.closest('thead') ? y + 50 : 0;
    return new DOMRect(x, top, cell ? 100 : row ? 300 : 600, row ? 40 : 400);
  });
}

async function press(element: Element, code: string): Promise<void> {
  await act(async () => {
    fireEvent.keyDown(element, { code });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** Lifts the first handle of a kind, moves it one step and drops it. */
async function move(name: string, arrow: string): Promise<void> {
  for (const handle of screen.getAllByRole('button', { name }).slice(0, 1)) {
    await press(handle, 'Space');
    await press(handle, arrow);
    await press(handle, 'Space');
  }
}

describe('reordering with the keyboard', () => {
  it('moves a column, and ignores a drop in place', async () => {
    stubLayout();
    show(DataGrid13);
    const before = headers();

    for (const handle of screen.getAllByRole('button', { name: 'Drag to reorder' }).slice(0, 1)) {
      await press(handle, 'Space');
      await press(handle, 'Space');
    }
    expect(headers()).toEqual(before);
    await move('Drag to reorder', 'ArrowRight');

    await waitFor(() => expect(headers()).not.toEqual(before));
    expect(headers().toSorted()).toEqual(before.toSorted());
  });

  it('moves a row, and ignores a drop in place', async () => {
    stubLayout();
    show(DataGrid14);
    const before = rows();

    for (const handle of screen
      .getAllByRole('button', { name: 'Drag to reorder row' })
      .slice(0, 1)) {
      await press(handle, 'Space');
      await press(handle, 'Space');
    }
    expect(rows()).toEqual(before);
    await move('Drag to reorder row', 'ArrowDown');

    await waitFor(() => expect(rows()).not.toEqual(before));
    expect(rows().toSorted()).toEqual(before.toSorted());
  });
});

describe('loading toggle', () => {
  it('swaps the skeletons for rows and back', async () => {
    const user = userEvent.setup();
    show(DataGrid21);
    expect(screen.queryByText('Approved')).not.toBeInTheDocument();

    await user.click(button('Disable Loading'));
    expect(screen.getAllByText(/Approved|Pending/).length).toBeGreaterThan(0);
    await user.click(button('Enable Loading'));

    expect(screen.queryByText(/Approved|Pending/)).not.toBeInTheDocument();
  });
});

const searchable: [string, Example, string][] = [
  ['card', DataGrid22, 'Copy'],
  ['frame', DataGrid23, 'Clear search'],
];

describe('searchable team grid', () => {
  it.each(searchable)('searches and clears in the %s', async (_, Grid, clear) => {
    const user = userEvent.setup();
    show(Grid);
    const all = rows();

    await user.type(screen.getByPlaceholderText('Search...'), 'zzzz');
    expect(rows()).not.toEqual(all);
    await user.click(button(clear));

    expect(rows()).toEqual(all);
  });

  it.each(searchable)('filters the %s by status', async (_, Grid) => {
    const user = userEvent.setup();
    show(Grid);
    const all = rows();
    const [trigger] = screen.getAllByRole('button', { name: /^Status$/ });
    if (!trigger) throw new Error('no status filter');
    await user.click(trigger);
    const [first, second] = await screen.findAllByRole('checkbox', { name: /Active|Inactive/ });
    if (!first || !second) throw new Error('no status filters');

    await user.click(first);
    await user.click(second);
    expect(trigger).toHaveTextContent('2');
    await user.click(second);
    expect(trigger).toHaveTextContent('1');
    await user.click(first);

    expect(rows()).toEqual(all);
  });
});

const actionGrids: [string, Example, string][] = [
  ['22', DataGrid22, 'Employee ID successfully copied'],
  ['23', DataGrid23, 'Employee ID successfully copied'],
  ['24', DataGrid24, 'Employee ID copied'],
  ['29', DataGrid29, 'Employee ID copied'],
];

describe('row actions', () => {
  it.each(actionGrids)('copies the employee id in grid %s', async (_, Grid, message) => {
    const user = userEvent.setup();
    const { toast } = await import('sonner');
    const success = vi.spyOn(toast, 'success');
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    show(Grid);
    const before = rows();

    // Edit and delete are placeholders: they close the menu and change nothing.
    await rowAction(user, 'Edit');
    await rowAction(user, 'Delete');
    expect(rows()).toEqual(before);
    await rowAction(user, 'Copy ID');

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(success).toHaveBeenLastCalledWith(message, expect.anything());
  });

  it('pins rows to the top and releases them', async () => {
    const user = userEvent.setup();
    show(DataGrid29);
    const before = rows();

    for (const trigger of screen.getAllByRole('button', { name: 'Row actions' }).slice(-1)) {
      await user.click(trigger);
    }
    await user.click(await screen.findByRole('menuitem', { name: 'Pin to top' }));
    expect(screen.getByText('1 pinned')).toBeInTheDocument();
    expect(rows()).not.toEqual(before);
    await rowAction(user, 'Unpin row');
    expect(screen.queryByText('1 pinned')).not.toBeInTheDocument();

    await rowAction(user, 'Pin to top');
    await user.click(button('Unpin all'));
    expect(screen.queryByText('1 pinned')).not.toBeInTheDocument();
  });
});

const statusGrids: [string, Example][] = [
  ['24', DataGrid24],
  ['25', DataGrid25],
  ['26', DataGrid26],
];

describe('status badges', () => {
  it.each(statusGrids)('marks a blocked member in grid %s', async (_, Grid) => {
    const user = userEvent.setup();
    show(Grid);
    const seen = new Set<string>();
    const read = (): void => {
      for (const label of ['Active', 'Blocked', 'Inactive', 'Pending']) {
        if (screen.queryAllByText(label).length > 0) seen.add(label);
      }
    };

    read();
    for (let page = 0; page < 4; page += 1) {
      const next = screen.queryByRole('button', { name: /next page/i });
      if (next) await user.click(next);
      read();
    }

    expect(seen).toContain('Blocked');
  });
});

describe('translated grid', () => {
  it('switches its labels and keeps a language selected', async () => {
    const user = userEvent.setup();
    show(DataGrid33);

    await user.click(button('DE'));
    expect(screen.getByText('Zeilen pro Seite')).toBeInTheDocument();
    // Pressing the chosen language again does not leave the grid without one.
    await user.click(button('DE'));
    expect(button('DE')).toHaveAttribute('aria-pressed', 'true');
    await user.click(button('日本語'));
    const table = screen.getByRole('table');

    expect(within(table).getByText('顧客')).toBeInTheDocument();
  });
});
