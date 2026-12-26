import { Pattern as ProductGrid } from '@repo/ui/components/examples/c-data-grid-31';
import { TooltipProvider } from '@repo/ui/components/tooltip';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';

// Only the clock is faked: the grid and its popups still need real timers.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 8, 1, 12));
});

afterEach(() => {
  vi.useRealTimers();
});

interface Grid {
  user: UserEvent;
  cell: (rowId: string, columnId: string) => HTMLElement;
}

function show(): Grid {
  const user = userEvent.setup();
  const { container } = render(
    <TooltipProvider>
      <ProductGrid />
    </TooltipProvider>,
  );
  const cell = (rowId: string, columnId: string): HTMLElement => {
    const found = container.querySelector(
      `tr[data-row-id="${rowId}"] td[data-col-id="${columnId}"]`,
    );
    if (!(found instanceof HTMLElement)) throw new Error(`no cell ${rowId}:${columnId}`);
    return found;
  };
  return { user, cell };
}

/** Lets the grid's focus and animation frame work land. */
async function settle(): Promise<void> {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 40)));
}

async function focus(grid: Grid, rowId: string, columnId: string): Promise<void> {
  await grid.user.click(grid.cell(rowId, columnId));
  await settle();
}

function paste(target: Element, text: string): void {
  fireEvent.paste(target, { clipboardData: { getData: () => text } });
}

async function contextMenu(target: Element, entry: string): Promise<void> {
  fireEvent.contextMenu(target);
  fireEvent.click(await screen.findByRole('menuitem', { name: entry }));
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
}

/** Toasts repeat their text in a live region, so more than one match is fine. */
async function announced(text: string): Promise<void> {
  expect((await screen.findAllByText(text)).length).toBeGreaterThan(0);
}

const names = (): string[] =>
  screen
    .getAllByRole('row')
    .filter((row) => row.closest('tbody') !== null)
    .map((row) => row.querySelector('td[data-col-id="name"]')?.textContent ?? '');

describe('cell editing', () => {
  it('commits text typed into the built in editor', async () => {
    const grid = show();

    await focus(grid, '1', 'name');
    await grid.user.keyboard('{Enter}');
    const editor = await screen.findByRole('textbox');
    await grid.user.clear(editor);
    await grid.user.type(editor, 'Boom arm{Enter}');

    await waitFor(() => expect(grid.cell('1', 'name')).toHaveTextContent('Boom arm'));
  });

  it('empties each kind of cell with Delete', async () => {
    const grid = show();
    const clear = async (column: string): Promise<void> => {
      await focus(grid, '1', column);
      await grid.user.keyboard('{Delete}');
      await settle();
    };

    for (const column of ['name', 'team', 'restock', 'stock', 'price', 'status']) {
      await clear(column);
    }

    expect(grid.cell('1', 'name')).toHaveTextContent('');
    expect(grid.cell('1', 'team')).not.toHaveTextContent('Alex');
    expect(grid.cell('1', 'restock')).toHaveTextContent('Pick date');
    expect(grid.cell('1', 'stock')).toHaveTextContent('0');
    expect(grid.cell('1', 'price')).toHaveTextContent('0.00');
    expect(grid.cell('1', 'status')).toHaveTextContent('Archived');
  });

  it('copies empty cells as empty fields', async () => {
    const grid = show();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    for (const column of ['name', 'status']) {
      await focus(grid, '1', column);
      await grid.user.keyboard('{Delete}');
      await settle();
    }

    await contextMenu(grid.cell('1', 'price'), 'Copy row');

    expect(writeText).toHaveBeenLastCalledWith(
      '\tAlex Johnson, Sarah Chen\t2026-09-04\t42\t189.00\t',
    );
    await contextMenu(grid.cell('1', 'name'), 'Duplicate');
    await waitFor(() => expect(names()).toContain(' copy'));
    await focus(grid, '1', 'status');
    await grid.user.keyboard('{Control>}a{/Control}');
    fireEvent.copy(grid.cell('1', 'status'), { clipboardData: { setData: () => {} } });
    expect((await screen.findAllByText(/^Copied \d\d cells to clipboard$/)).length).toBeGreaterThan(
      0,
    );
  });

  it('parses a pasted row and reports what it could not apply', async () => {
    const grid = show();
    await focus(grid, '2', 'name');

    paste(
      grid.cell('2', 'name'),
      'Speaker\tdavid@example.com, Nobody\t2026-12-24\t5 pcs\t$12.5\tarchived',
    );
    await waitFor(() => expect(grid.cell('2', 'price')).toHaveTextContent('12.50'));
    expect(grid.cell('2', 'team')).toHaveTextContent('David');
    expect(grid.cell('2', 'restock')).toHaveTextContent('Dec 24, 2026');
    expect(grid.cell('2', 'stock')).toHaveTextContent('5');
    expect(grid.cell('2', 'status')).toHaveTextContent('Archived');

    await focus(grid, '3', 'restock');
    paste(grid.cell('3', 'restock'), 'soon');
    await announced('1 value could not be applied');
    paste(grid.cell('3', 'restock'), 'soon\tmany\tfree\tgone');
    await announced('4 values could not be applied');

    await focus(grid, '3', 'restock');
    paste(grid.cell('3', 'restock'), ' ');
    await waitFor(() => expect(grid.cell('3', 'restock')).toHaveTextContent('Pick date'));
  });

  it('opens the control of a custom cell from the keyboard', async () => {
    const grid = show();

    await focus(grid, '1', 'status');
    // Typing must not click a control that cannot take text.
    await grid.user.keyboard('x');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await grid.user.keyboard('{Enter}');
    await grid.user.click(await screen.findByRole('option', { name: 'Archived' }));
    await waitFor(() => expect(grid.cell('1', 'status')).toHaveTextContent('Archived'));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

    await focus(grid, '2', 'team');
    await grid.user.keyboard('{Enter}');
    await grid.user.click(await screen.findByRole('option', { name: /Maria Garcia/ }));

    await waitFor(() => expect(grid.cell('2', 'team')).toHaveTextContent('Maria'));
  });

  it('removes a team member from the chip', async () => {
    const grid = show();

    // The first press only focuses the cell, the second reaches the button.
    await focus(grid, '1', 'team');
    const chips = within(grid.cell('1', 'team'));
    await grid.user.click(chips.getByRole('button', { name: 'Remove Sarah Chen' }));

    expect(grid.cell('1', 'team')).not.toHaveTextContent('Sarah');
    expect(grid.cell('1', 'team')).toHaveTextContent('Alex');
  });

  it('picks and clears a restock date from its calendar', async () => {
    const grid = show();
    const open = async (): Promise<void> => {
      await focus(grid, '1', 'restock');
      await grid.user.click(within(grid.cell('1', 'restock')).getByRole('button'));
    };

    await open();
    await grid.user.click(await screen.findByRole('button', { name: /September 9th, 2026/ }));
    await waitFor(() => expect(grid.cell('1', 'restock')).toHaveTextContent('Sep 9, 2026'));
    await open();
    await grid.user.click(await screen.findByRole('button', { name: /September 9th, 2026/ }));

    await waitFor(() => expect(grid.cell('1', 'restock')).toHaveTextContent('Pick date'));
  });
});

describe('row actions', () => {
  it('adds a row, moving to the page it lands on', async () => {
    const grid = show();
    const add = screen.getByRole('button', { name: 'Add row' });

    for (let count = 0; count < 4; count += 1) {
      await grid.user.click(add);
      await settle();
    }

    expect(names()).toHaveLength(1);
    expect(grid.cell('p11', 'sku')).toHaveTextContent('PR-0011');
    await contextMenu(grid.cell('p11', 'sku'), 'Delete row');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('The row is removed from the grid.');
    await grid.user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(names()).toHaveLength(10));
  });

  it('keeps an added row marked as new after it is edited', async () => {
    const grid = show();
    await grid.user.click(screen.getByRole('button', { name: 'Add row' }));
    await settle();
    await focus(grid, 'p8', 'stock');

    paste(grid.cell('p8', 'stock'), '9');

    await waitFor(() => expect(grid.cell('p8', 'stock')).toHaveTextContent('9'));
    expect(grid.cell('p8', 'sku').closest('tr')).toHaveAttribute('data-row-status', 'new');
  });

  it('has nothing to copy or clear before a cell is focused', async () => {
    const grid = show();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    const row = grid.cell('1', 'sku').closest('tr');
    if (row === null) throw new Error('no row');

    await contextMenu(row, 'Copy');
    await contextMenu(row, 'Clear');
    await contextMenu(row, 'Edit cell');

    expect(writeText).not.toHaveBeenCalled();
    expect(grid.cell('1', 'sku')).toHaveTextContent('AU-1042');
  });

  it('closes the calendar without changing the date', async () => {
    const grid = show();
    await focus(grid, '1', 'restock');
    await grid.user.click(within(grid.cell('1', 'restock')).getByRole('button'));
    await screen.findByRole('button', { name: /September 9th, 2026/ });

    await grid.user.keyboard('{Escape}');

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /September 9th, 2026/ })).not.toBeInTheDocument(),
    );
    expect(grid.cell('1', 'restock')).toHaveTextContent('Sep 4, 2026');
  });

  it('duplicates a row below its source', async () => {
    const grid = show();

    await contextMenu(grid.cell('1', 'sku'), 'Duplicate');

    expect(names().slice(0, 2)).toEqual(['Studio Headphones', 'Studio Headphones copy']);
  });

  it('asks before deleting a row', async () => {
    const grid = show();

    await contextMenu(grid.cell('2', 'sku'), 'Delete row');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('"Desktop Speakers" is removed');
    await grid.user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(names()).toContain('Desktop Speakers');

    await contextMenu(grid.cell('2', 'sku'), 'Delete row');
    await grid.user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await contextMenu(grid.cell('2', 'sku'), 'Delete row');
    await grid.user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(names()).not.toContain('Desktop Speakers'));
  });

  it('edits, copies and clears the cell under the pointer', async () => {
    const grid = show();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');

    await contextMenu(grid.cell('1', 'name'), 'Edit cell');
    expect(await screen.findByRole('textbox')).toHaveValue('Studio Headphones');
    await grid.user.keyboard('{Escape}');

    await contextMenu(grid.cell('1', 'sku'), 'Copy');
    expect(writeText).toHaveBeenLastCalledWith('AU-1042');
    await announced('Copied 1 cell to clipboard');
    await contextMenu(grid.cell('2', 'price'), 'Clear');

    await waitFor(() => expect(grid.cell('2', 'price')).toHaveTextContent('0.00'));
  });

  it('keeps a selection that is right clicked, and owns presses on controls', async () => {
    const grid = show();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    await focus(grid, '1', 'stock');
    await grid.user.keyboard('{Shift>}{ArrowRight}{/Shift}');

    await contextMenu(grid.cell('1', 'stock'), 'Copy');
    expect(writeText).toHaveBeenLastCalledWith('42\t189.00');
    await announced('Copied 2 cells to clipboard');

    const trigger = within(grid.cell('1', 'restock')).getByText('Sep 4, 2026');
    await contextMenu(trigger, 'Copy');

    expect(writeText).toHaveBeenLastCalledWith('Sep 4, 2026');
    expect(screen.queryByRole('grid', { name: /September/ })).not.toBeInTheDocument();
  });

  it('marks the row while its menu is open and ignores the headers', async () => {
    const grid = show();
    fireEvent.contextMenu(screen.getByRole('columnheader', { name: /Product/ }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.contextMenu(grid.cell('1', 'sku'));
    await screen.findByRole('menu');
    expect(grid.cell('1', 'sku').closest('tr')).toHaveAttribute('data-context-open');
    await grid.user.keyboard('{Escape}');

    await waitFor(() =>
      expect(grid.cell('1', 'sku').closest('tr')).not.toHaveAttribute('data-context-open'),
    );
  });

  it('cuts cells, and skips the menu actions that have no cell', async () => {
    const grid = show();
    await focus(grid, '1', 'stock');

    fireEvent.cut(grid.cell('1', 'stock'), { clipboardData: { setData: () => {} } });

    await announced('Cut 1 cell to clipboard');
    await waitFor(() => expect(grid.cell('1', 'stock')).toHaveTextContent('0'));
  });
});

describe('selection feedback', () => {
  it('updates one message while it is fresh and adds another later', async () => {
    const grid = show();
    await focus(grid, '1', 'name');

    await grid.user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    await announced('Selected 2 x 1 (2 cells)');
    await grid.user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    await announced('Selected 3 x 1 (3 cells)');
    vi.setSystemTime(new Date(2026, 8, 1, 13));
    await grid.user.keyboard('{Shift>}{ArrowDown}{/Shift}');

    await announced('Selected 4 x 1 (4 cells)');
  });
});
