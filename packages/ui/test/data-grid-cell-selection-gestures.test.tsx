import { act, fireEvent, screen } from '@testing-library/react';
import { z } from 'zod';

import {
  ageEdit,
  boundsText,
  COLUMNS,
  focusCell,
  focusedId,
  query,
  renderSheet,
  selectRange,
  settle,
  type Columns,
  type Sheet,
  type SheetOptions,
} from './data-grid-cell-selection.fixtures';

const handle = (sheet: Sheet): HTMLElement =>
  query(sheet.root, '[data-slot="data-grid-cell-fill-handle"]', HTMLElement);

let under: Element | null = null;

beforeEach(() => {
  under = null;
  document.elementFromPoint = () => under;
});

const over = (element: Element | null): void => {
  under = element;
  fireEvent.mouseMove(document);
};

const drag = (sheet: Sheet, rowId: string, columnId: string): void => {
  fireEvent.mouseDown(handle(sheet));
  over(sheet.cell(rowId, columnId));
};

const release = (): void => {
  fireEvent.mouseUp(document);
};

const targets = (sheet: Sheet): string[] =>
  Array.from(sheet.root.querySelectorAll('td[data-cell-fill-target]'), (cell) => {
    const row = cell.closest('tr')?.getAttribute('data-row-id') ?? '';
    return `${row}:${cell.getAttribute('data-col-id') ?? ''}`;
  });

const preview = (sheet: Sheet): HTMLElement =>
  query(sheet.root, '[data-slot="data-grid-cell-fill-preview"]', HTMLElement);

const Changes = z.object({
  source: z.string(),
  changes: z.array(
    z.object({ rowId: z.string(), columnId: z.string(), value: z.json().optional() }),
  ),
  rejected: z.array(z.object({ rowId: z.string(), columnId: z.string(), raw: z.string() })),
});

const batch = (mock: ReturnType<typeof vi.fn>): z.infer<typeof Changes> =>
  Changes.parse(mock.mock.calls.at(0)?.at(0));

const filling = (options: SheetOptions = {}, rowId = '1', columnId = 'name') => {
  const onCellsChange = vi.fn();
  const sheet = renderSheet({
    onCellsChange,
    tableLayout: { cellFillHandle: true },
    ...options,
  });
  focusCell(sheet, rowId, columnId);
  return { sheet, onCellsChange };
};

describe('fill handle', () => {
  it('previews and fills down, repeating the source rows', () => {
    const { sheet, onCellsChange } = filling();
    selectRange(sheet, ['1', 'name'], ['2', 'name']);

    drag(sheet, '4', 'name');
    expect(targets(sheet)).toEqual(['3:name', '4:name']);
    expect(preview(sheet).style.display).toBe('block');
    expect(sheet.viewport()).toHaveAttribute('data-cell-filling');
    over(sheet.cell('4', 'name'));
    release();

    expect(batch(onCellsChange)).toMatchObject({
      source: 'fill',
      changes: [
        { rowId: '3', columnId: 'name', value: 'Cara' },
        { rowId: '4', columnId: 'name', value: 'Abe' },
      ],
    });
    expect(boundsText(sheet)).toBe('0-3/0-0');
    expect(targets(sheet)).toEqual([]);
    expect(sheet.viewport()).not.toHaveAttribute('data-cell-filling');
  });

  it('fills right, formatting and parsing across column types', () => {
    const { sheet, onCellsChange } = filling({}, '1', 'name');

    drag(sheet, '1', 'note');
    expect(targets(sheet)).toEqual(['1:team', '1:age']);
    release();

    expect(batch(onCellsChange)).toMatchObject({
      changes: [{ columnId: 'team', value: 'Cara' }],
      rejected: [{ columnId: 'age', raw: 'Cara' }],
    });
    expect(boundsText(sheet)).toBe('0-0/0-3');
  });

  it('uses the source format, then the target parse, across columns', () => {
    const columns: Columns = [
      { accessorKey: 'age', header: 'Age', meta: { cellEdit: ageEdit } },
      {
        id: 'copy',
        accessorFn: () => '',
        header: 'Copy',
        meta: { cellEdit: { parse: (raw: string) => `got ${raw}` } },
      },
      { id: 'blank', accessorFn: () => 0, header: 'Blank', meta: { cellEdit: {} } },
    ];
    const formatted = filling({ columns }, '1', 'age');
    drag(formatted.sheet, '1', 'blank');
    release();
    expect(batch(formatted.onCellsChange).changes).toMatchObject([
      { columnId: 'copy', value: 'got 41y' },
      { columnId: 'blank', value: 41 },
    ]);
    formatted.sheet.unmount();

    const plain = filling(
      {
        columns: [
          { accessorKey: 'age', header: 'Age', meta: { cellEdit: {} } },
          ...columns.slice(1, 2),
        ],
      },
      '3',
      'age',
    );
    drag(plain.sheet, '3', 'copy');
    release();
    expect(batch(plain.onCellsChange).changes).toMatchObject([{ value: 'got ' }]);
  });

  it('skips rows that are not editable', () => {
    const columns: Columns = [
      {
        accessorKey: 'name',
        header: 'Name',
        meta: {
          cellEdit: {
            editable: (row: object) => z.object({ id: z.literal('1') }).safeParse(row).success,
          },
        },
      },
      { accessorKey: 'team', header: 'Team', meta: { cellEdit: {} } },
    ];
    const down = filling({ columns }, '1', 'name');
    drag(down.sheet, '2', 'name');
    expect(targets(down.sheet)).toEqual([]);
    release();
    expect(down.onCellsChange).not.toHaveBeenCalled();
    down.sheet.unmount();

    const right = filling({ columns }, '2', 'team');
    selectRange(right.sheet, ['2', 'name'], ['2', 'name']);
    drag(right.sheet, '2', 'team');
    release();
    expect(batch(right.onCellsChange).changes).toMatchObject([{ columnId: 'team' }]);
  });

  it('skips a read-only target column when filling right', () => {
    const { sheet, onCellsChange } = filling(
      {
        columns: [
          ...COLUMNS.slice(0, 1),
          {
            accessorKey: 'team',
            header: 'Team',
            meta: { cellEdit: { editable: (row: object) => row === null } },
          },
        ],
      },
      '1',
      'name',
    );

    drag(sheet, '1', 'team');
    release();

    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it('retracts the preview when dragged back to the source', () => {
    const { sheet, onCellsChange } = filling();

    drag(sheet, '2', 'name');
    over(sheet.cell('1', 'name'));
    expect(targets(sheet)).toEqual([]);
    release();

    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it('ignores pointers outside the grid cells', () => {
    const { sheet } = filling();
    const stray = document.createElement('table');
    stray.innerHTML = '<tbody><tr data-row-id="2"><td data-col-id="name"></td></tr></tbody>';
    document.body.append(stray);
    const foreign = document.createElement('tr');
    foreign.setAttribute('data-row-id', 'x');
    foreign.innerHTML = '<td data-col-id="name"></td>';
    const blank = document.createElement('tr');
    blank.setAttribute('data-row-id', '');
    query(sheet.grid(), 'tbody', HTMLTableSectionElement).append(foreign, blank);

    fireEvent.mouseDown(handle(sheet));
    over(null);
    over(sheet.viewport());
    over(query(stray, 'td', HTMLTableCellElement));
    over(query(foreign, 'td', HTMLTableCellElement));
    const unknownColumn = sheet.cell('2', 'name');
    unknownColumn.setAttribute('data-col-id', 'zzz');
    over(unknownColumn);

    expect(targets(sheet)).toEqual([]);
    release();
    stray.remove();
  });

  it('cancels with Escape without clearing the selection', () => {
    const { sheet, onCellsChange } = filling();

    drag(sheet, '3', 'name');
    fireEvent.keyDown(sheet.grid(), { key: 'a' });
    fireEvent.keyDown(sheet.grid(), { key: 'Escape' });

    expect(targets(sheet)).toEqual([]);
    expect(boundsText(sheet)).toBe('0-0/0-0');
    release();
    expect(onCellsChange).not.toHaveBeenCalled();
  });

  it('skips cells and rows missing from the page while previewing', () => {
    const { sheet } = filling();
    sheet.cell('2', 'name').setAttribute('data-col-id', 'gone');

    drag(sheet, '3', 'name');

    expect(targets(sheet)).toEqual(['3:name']);
    query(sheet.grid(), 'tbody', HTMLTableSectionElement).replaceChildren(
      ...[sheet.cell('1', 'name'), sheet.cell('4', 'name')].flatMap((cell) =>
        Array.from(cell.parentElement ? [cell.parentElement] : []),
      ),
    );
    over(sheet.cell('4', 'name'));
    expect(targets(sheet)).toEqual(['4:name']);
    release();
  });

  it('hides the outline when the source cells are not rendered', () => {
    const { sheet } = filling();
    sheet.cell('1', 'name').setAttribute('data-col-id', 'gone');

    fireEvent.mouseDown(handle(sheet));
    over(sheet.cell('1', 'team'));

    expect(preview(sheet).style.display).toBe('none');
    release();
  });

  it('does nothing without a change handler', () => {
    const sheet = renderSheet();
    focusCell(sheet, '1', 'name');
    const fake = document.createElement('span');
    fake.dataset.slot = 'data-grid-cell-fill-handle';
    sheet.cell('1', 'name').append(fake);

    fireEvent.mouseDown(fake);
    over(sheet.cell('3', 'name'));
    expect(targets(sheet)).toEqual(['2:name', '3:name']);
    release();

    expect(sheet.viewport()).not.toHaveAttribute('data-cell-filling');
  });

  it('will not start without one rendered source region', () => {
    const { sheet } = filling();
    act(() =>
      sheet
        .table()
        .selectCellRange(
          { anchorRowId: '3', anchorColumnId: 'name', focusRowId: '3', focusColumnId: 'name' },
          { mode: 'include' },
        ),
    );
    const fake = document.createElement('span');
    fake.dataset.slot = 'data-grid-cell-fill-handle';
    sheet.cell('1', 'note').append(fake);

    fireEvent.mouseDown(fake);
    expect(sheet.viewport()).not.toHaveAttribute('data-cell-filling');

    act(() => sheet.table().resetCellSelection(true));
    fireEvent.mouseDown(fake);
    expect(sheet.viewport()).not.toHaveAttribute('data-cell-filling');

    selectRange(sheet, ['1', 'name'], ['1', 'name']);
    sheet.cell('1', 'name').closest('tr')?.removeAttribute('data-row-id');
    fireEvent.mouseDown(fake);
    expect(sheet.viewport()).not.toHaveAttribute('data-cell-filling');
  });
});

const widgets: Columns = [
  { accessorKey: 'name', header: 'Name', cell: () => <button type="button">menu</button> },
  { accessorKey: 'team', header: 'Team', cell: () => <input type="checkbox" aria-label="c" /> },
  { accessorKey: 'age', header: 'Age', cell: () => <span data-cell-interactive="">own</span> },
  {
    accessorKey: 'note',
    header: 'Note',
    cell: () => (
      <div data-cell-control="">
        <span>strip</span>
      </div>
    ),
  },
];

const button = (sheet: Sheet, rowId: string): HTMLButtonElement =>
  query(sheet.cell(rowId, 'name'), 'button', HTMLButtonElement);

/** A press the way a browser dispatches it; false for an event someone swallowed. */
const press = (element: Element, init: MouseEventInit = {}) => ({
  pointerDown: fireEvent.pointerDown(element, { button: 0, ...init }),
  mouseDown: fireEvent.mouseDown(element, { button: 0, ...init }),
  click: fireEvent.click(element, { button: 0, ...init }),
});

describe('two-step controls', () => {
  it('focuses the cell on the first press and activates on the second', async () => {
    const sheet = renderSheet({ columns: widgets });

    expect(press(button(sheet, '1'))).toEqual({
      pointerDown: true,
      mouseDown: false,
      click: false,
    });
    await settle();
    expect(focusedId(sheet)).toBe('1:name');
    expect(sheet.grid()).toHaveFocus();
    fireEvent.mouseUp(document);

    expect(press(button(sheet, '1'))).toEqual({ pointerDown: true, mouseDown: true, click: true });
  });

  it('only focuses in single mode', () => {
    const sheet = renderSheet({
      columns: widgets,
      tableLayout: { cellSelectionMode: 'single' },
    });

    press(query(sheet.cell('2', 'note'), 'span', HTMLSpanElement));

    expect(focusedId(sheet)).toBe('2:note');
    expect(boundsText(sheet)).toBe('1-1/3-3');
  });

  it('leaves checkboxes, interactive widgets and modified presses alone', () => {
    const sheet = renderSheet({ columns: widgets });
    const clicked = (element: Element, init: MouseEventInit = {}): boolean =>
      press(element, init).click;

    expect(clicked(query(sheet.cell('1', 'team'), 'input', HTMLInputElement))).toBe(true);
    expect(clicked(query(sheet.cell('1', 'age'), 'span', HTMLSpanElement))).toBe(true);
    expect(clicked(button(sheet, '2'), { shiftKey: true })).toBe(true);
    expect(clicked(button(sheet, '3'), { ctrlKey: true })).toBe(true);
    expect(clicked(button(sheet, '3'), { metaKey: true })).toBe(true);
    expect(clicked(button(sheet, '4'), { button: 2 })).toBe(true);
    expect(clicked(sheet.cell('4', 'note'))).toBe(true);
  });

  it('skips interception in click mode, outside cells and on opted-out columns', () => {
    const sheet = renderSheet({
      columns: widgets,
      tableLayout: { cellEditMode: 'click' },
    });
    expect(press(button(sheet, '1')).click).toBe(true);
    sheet.unmount();

    const opted = renderSheet({
      columns: widgets.slice(0, 1).map((column) => ({ ...column, enableCellSelection: false })),
      extra: <button type="button">outside</button>,
    });
    expect(press(button(opted, '1')).click).toBe(true);
    expect(press(screen.getByRole('button', { name: 'outside' })).click).toBe(true);
    const stray = button(opted, '2');
    stray.closest('td')?.setAttribute('data-col-id', 'unknown');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(press(stray).click).toBe(true);
    vi.restoreAllMocks();
  });

  it('gives up when the pressed cell cannot be resolved', () => {
    const sheet = renderSheet({ columns: widgets });
    const lost = (mutate: (cell: HTMLTableCellElement, row: Element) => void, rowId: string) => {
      const cell = sheet.cell(rowId, 'name');
      const target = button(sheet, rowId);
      const row = cell.closest('tr');
      if (!row) throw new Error('no row');
      fireEvent.pointerDown(target, { button: 0 });
      mutate(cell, row);
      fireEvent.mouseDown(target, { button: 0 });
      fireEvent.click(target);
    };

    lost((_cell, row) => row.removeAttribute('data-row-id'), '1');
    lost((cell) => cell.removeAttribute('data-col-id'), '2');
    lost((_cell, row) => row.setAttribute('data-row-id', 'nobody'), '3');

    expect(focusedId(sheet)).toBe('none');
  });
});

describe('drag selection', () => {
  const clickThrough = (sheet: Sheet): boolean => fireEvent.click(sheet.cell('2', 'name'));

  it('swallows the click that ends a drag which grew the range', async () => {
    const sheet = renderSheet();

    fireEvent.mouseDown(sheet.cell('1', 'name'), { button: 0 });
    expect(sheet.viewport()).toHaveAttribute('data-cell-selecting');
    selectRange(sheet, ['1', 'name'], ['2', 'name']);
    fireEvent.mouseUp(document);

    expect(sheet.viewport()).not.toHaveAttribute('data-cell-selecting');
    expect(clickThrough(sheet)).toBe(false);
    await settle();
    expect(clickThrough(sheet)).toBe(true);
  });

  it('lets a motionless click through', () => {
    const sheet = renderSheet();
    selectRange(sheet, ['1', 'name'], ['2', 'name']);
    vi.spyOn(sheet.table(), 'getSelectedCellCount').mockReturnValue(2);

    fireEvent.mouseDown(sheet.grid(), { button: 0 });
    fireEvent.mouseUp(document);
    expect(clickThrough(sheet)).toBe(true);
  });

  it('counts a press with no range yet', () => {
    const sheet = renderSheet();

    fireEvent.mouseDown(sheet.cell('1', 'name'), { button: 2 });
    fireEvent.mouseDown(query(sheet.grid(), 'th', HTMLTableCellElement), { button: 0 });

    expect(sheet.viewport()).not.toHaveAttribute('data-cell-selecting');
  });

  it('takes the keyboard back after a modifier press', async () => {
    const sheet = renderSheet({ columns: widgets });
    focusCell(sheet, '1', 'name');

    for (const init of [{ shiftKey: true }, { ctrlKey: true }, { metaKey: true }]) {
      button(sheet, '2').focus();
      fireEvent.mouseDown(button(sheet, '2'), { button: 0, ...init });
      await settle();
      expect(sheet.grid()).toHaveFocus();
    }
  });

  it('ignores presses in a popup and modifier presses outside cells', async () => {
    const sheet = renderSheet();
    const popup = document.createElement('dialog');
    sheet.viewport().appendChild(popup);

    fireEvent.mouseDown(popup, { button: 0 });
    fireEvent.mouseDown(sheet.viewport(), { button: 0, shiftKey: true });
    await settle();

    expect(sheet.grid()).not.toHaveFocus();
  });
});
