import { act, fireEvent, screen } from '@testing-library/react';

import {
  boundsText,
  COLUMNS,
  focusCell,
  focusedId,
  PEOPLE,
  query,
  renderSheet,
  settle,
  type Columns,
  type Sheet,
  type SheetOptions,
} from './data-grid-cell-selection.fixtures';

const key = (sheet: Sheet, name: string, init: KeyboardEventInit = {}): boolean =>
  fireEvent.keyDown(sheet.grid(), { key: name, ...init });

const start = (options: SheetOptions = {}, rowId = '1', columnId = 'name'): Sheet => {
  const sheet = renderSheet(options);
  focusCell(sheet, rowId, columnId);
  return sheet;
};

const activeDescendant = (sheet: Sheet): string | null =>
  sheet.grid().getAttribute('aria-activedescendant');

describe('arrow keys', () => {
  it('steps in visual space and stops at the edges', async () => {
    const sheet = start();

    key(sheet, 'ArrowUp');
    key(sheet, 'ArrowLeft');
    expect(focusedId(sheet)).toBe('1:name');
    key(sheet, 'ArrowRight');
    key(sheet, 'ArrowDown');
    expect(focusedId(sheet)).toBe('2:team');
    key(sheet, 'ArrowLeft');
    key(sheet, 'ArrowUp');
    expect(focusedId(sheet)).toBe('1:name');
    await settle();
    expect(activeDescendant(sheet)).toBe(sheet.cell('1', 'name').id);
  });

  it('mirrors left and right in a right-to-left grid', () => {
    const sheet = start();
    sheet.viewport().style.direction = 'rtl';

    key(sheet, 'ArrowLeft');
    expect(focusedId(sheet)).toBe('1:team');
    key(sheet, 'ArrowRight');
    expect(focusedId(sheet)).toBe('1:name');
  });

  it('jumps to the grid edges with Ctrl or Cmd', () => {
    const sheet = start();

    key(sheet, 'ArrowDown', { ctrlKey: true });
    key(sheet, 'ArrowRight', { metaKey: true });
    expect(focusedId(sheet)).toBe('4:note');
    key(sheet, 'ArrowUp', { ctrlKey: true });
    key(sheet, 'ArrowLeft', { ctrlKey: true });
    expect(focusedId(sheet)).toBe('1:name');
  });

  it('extends jumps from the anchor with Shift', () => {
    const sheet = start({}, '2', 'team');

    key(sheet, 'ArrowDown', { ctrlKey: true, shiftKey: true });
    key(sheet, 'ArrowRight', { ctrlKey: true, shiftKey: true });
    expect(boundsText(sheet)).toBe('1-3/1-3');
    key(sheet, 'ArrowUp', { ctrlKey: true, shiftKey: true });
    key(sheet, 'ArrowLeft', { ctrlKey: true, shiftKey: true });
    expect(boundsText(sheet)).toBe('0-1/0-1');
  });

  it('keeps jumps single-cell in single mode', () => {
    const sheet = start({ tableLayout: { cellSelectionMode: 'single' } });

    key(sheet, 'ArrowDown', { ctrlKey: true, shiftKey: true });
    key(sheet, 'ArrowRight', { ctrlKey: true, shiftKey: true });
    key(sheet, 'End', { shiftKey: true });
    expect(boundsText(sheet)).toBe('3-3/3-3');
    key(sheet, 'ArrowUp', { shiftKey: true });
    expect(boundsText(sheet)).toBe('2-2/3-3');
    key(sheet, 'Home', { ctrlKey: true, shiftKey: true });
    expect(boundsText(sheet)).toBe('0-0/0-0');
  });

  it('leaves the key alone when there is nothing to jump from', () => {
    const sheet = renderSheet();

    expect(key(sheet, 'ArrowDown', { ctrlKey: true })).toBe(true);
    expect(key(sheet, 'Home')).toBe(true);
    expect(key(sheet, 'PageDown')).toBe(true);
    expect(focusedId(sheet)).toBe('none');
  });

  it('asks the library to move when no cell is focused', () => {
    for (const name of ['ArrowDown', 'Enter', 'Tab']) {
      const sheet = renderSheet();
      const move = vi.spyOn(sheet.table(), 'moveCellSelection');

      key(sheet, name);

      expect(move).toHaveBeenCalledOnce();
      sheet.unmount();
    }
  });

  it('does not jump from a row the display order no longer holds', () => {
    const sheet = start({}, '4', 'name');
    vi.spyOn(sheet.table(), 'getRowsInDisplayOrder').mockReturnValue(
      sheet.table().getRowsInDisplayOrder().slice(0, 1),
    );

    expect(key(sheet, 'Home')).toBe(true);
  });

  it('has no jump target without selectable columns', () => {
    const sheet = start();
    for (const column of sheet.table().getAllLeafColumns())
      column.columnDef.enableCellSelection = false;

    expect(key(sheet, 'End')).toBe(true);
  });

  it('falls back to the library move when the position cannot be resolved', () => {
    const sheet = start();
    const move = vi.spyOn(sheet.table(), 'moveCellSelection');
    vi.spyOn(sheet.viewport(), 'querySelectorAll').mockReturnValue(
      document.createDocumentFragment().querySelectorAll('tr'),
    );

    key(sheet, 'ArrowDown');
    expect(move).toHaveBeenCalledWith('down');
    // Each state change publishes a new table object, so watch the new one.
    const moveAgain = vi.spyOn(sheet.table(), 'moveCellSelection');
    key(sheet, 'Enter', { shiftKey: true });

    expect(moveAgain).toHaveBeenCalledWith('up');
  });

  it('falls back to the library move for a column that opted out', () => {
    const sheet = start();
    for (const column of sheet.table().getAllLeafColumns())
      column.columnDef.enableCellSelection = false;
    const move = vi.spyOn(sheet.table(), 'moveCellSelection');

    key(sheet, 'ArrowRight');

    expect(move).toHaveBeenCalledWith('right');
  });
});

describe('shift arrows', () => {
  it('grows and shrinks the range and follows its moving corner', async () => {
    const sheet = start({}, '2', 'team');
    const scrolled: Element[] = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      scrolled.push(this);
    });

    key(sheet, 'ArrowDown', { shiftKey: true });
    key(sheet, 'ArrowRight', { shiftKey: true });
    await settle();
    expect(boundsText(sheet)).toBe('1-2/1-2');
    expect(scrolled.at(-1)).toBe(sheet.cell('3', 'age'));
    key(sheet, 'ArrowUp', { shiftKey: true });
    key(sheet, 'ArrowUp', { shiftKey: true });
    key(sheet, 'ArrowLeft', { shiftKey: true });
    key(sheet, 'ArrowLeft', { shiftKey: true });
    expect(boundsText(sheet)).toBe('0-1/0-1');
    vi.restoreAllMocks();
  });

  it('steps the corner onto a pinned row the library cannot reach', () => {
    const sheet = start({ pageSize: 2, pinned: { bottom: ['4'] } }, '2', 'name');

    key(sheet, 'ArrowDown', { shiftKey: true });

    expect(sheet.table().getSelectedCellRangesData().flat(2).length).toBeGreaterThan(1);
  });

  it('does nothing at an edge or without a focused cell', () => {
    const sheet = start();
    key(sheet, 'ArrowUp', { shiftKey: true });
    expect(boundsText(sheet)).toBe('0-0/0-0');

    vi.spyOn(sheet.table(), 'getFocusedCell').mockReturnValue(undefined);
    const extend = vi.spyOn(sheet.table(), 'extendCellSelection').mockImplementation(() => {});
    const select = vi.spyOn(sheet.table(), 'selectCellRange');
    key(sheet, 'ArrowUp', { shiftKey: true });
    expect(extend).toHaveBeenCalledWith('up');
    expect(select).not.toHaveBeenCalled();
  });

  it('follows nothing when a grown range has no focused cell', () => {
    const sheet = start();
    vi.spyOn(sheet.table(), 'getFocusedCell').mockReturnValue(undefined);

    expect(key(sheet, 'ArrowDown', { shiftKey: true })).toBe(false);
    expect(boundsText(sheet)).toBe('0-1/0-0');
  });

  it('starts from the focused cell when no range can be read back', () => {
    const sheet = start();
    vi.spyOn(sheet.table(), 'extendCellSelection').mockImplementation(() => {});
    vi.spyOn(sheet.table(), 'getCellSelectionBounds').mockReturnValue([]);
    const select = vi.spyOn(sheet.table(), 'selectCellRange');

    key(sheet, 'ArrowDown', { shiftKey: true });

    expect(select).toHaveBeenCalledWith(
      { anchorRowId: '1', anchorColumnId: 'name', focusRowId: '2', focusColumnId: 'name' },
      { mode: 'replace' },
    );
  });

  it('keeps the focused cell as the anchor when the bounds are stale', () => {
    const sheet = start();
    vi.spyOn(sheet.table(), 'getCellSelectionBounds').mockReturnValue([
      { minRowIndex: 0, maxRowIndex: 99, minColumnIndex: 0, maxColumnIndex: 99 },
    ]);
    const select = vi.spyOn(sheet.table(), 'selectCellRange');

    key(sheet, 'ArrowDown', { shiftKey: true, ctrlKey: true });

    expect(select).toHaveBeenCalledWith(
      { anchorRowId: '1', anchorColumnId: 'name', focusRowId: '4', focusColumnId: 'name' },
      { mode: 'replace' },
    );
  });

  it('anchors a jump on the focused cell when no bound exists', () => {
    const sheet = start();
    vi.spyOn(sheet.table(), 'getCellSelectionBounds').mockReturnValue([]);
    const select = vi.spyOn(sheet.table(), 'selectCellRange');

    key(sheet, 'End', { shiftKey: true });

    expect(select).toHaveBeenCalledWith(
      { anchorRowId: '1', anchorColumnId: 'name', focusRowId: '1', focusColumnId: 'note' },
      { mode: 'replace' },
    );
  });
});

describe('Home, End and paging', () => {
  it('moves to the row ends, or the grid corners with Ctrl', () => {
    const sheet = start({}, '2', 'team');

    key(sheet, 'End');
    expect(focusedId(sheet)).toBe('2:note');
    key(sheet, 'Home', { ctrlKey: true });
    expect(focusedId(sheet)).toBe('1:name');
    key(sheet, 'End', { metaKey: true });
    expect(focusedId(sheet)).toBe('4:note');
    key(sheet, 'Home');
    expect(focusedId(sheet)).toBe('4:name');
  });

  it('pages by ten rows when the layout is unmeasurable', () => {
    const sheet = start();

    key(sheet, 'PageDown');
    expect(focusedId(sheet)).toBe('4:name');
    key(sheet, 'PageUp', { shiftKey: true });
    expect(boundsText(sheet)).toBe('0-3/0-0');
  });

  it('pages by the rows that fit the scroller', () => {
    const sheet = start();
    const viewport = sheet.viewport();
    const parent = viewport.parentElement;
    if (!parent) throw new Error('no parent');
    Object.defineProperty(parent, 'scrollHeight', { configurable: true, value: 400 });
    Object.defineProperty(parent, 'clientHeight', { configurable: true, value: 90 });
    vi.spyOn(HTMLTableRowElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 100, 30),
    );

    key(sheet, 'PageDown');

    expect(focusedId(sheet)).toBe('3:name');
    vi.restoreAllMocks();
  });

  it('never lands on a row outside the page', () => {
    const sheet = start({ pageSize: 2 });

    key(sheet, 'ArrowDown', { ctrlKey: true });
    expect(focusedId(sheet)).toBe('2:name');
  });

  it('walks forward again when jumping back onto the page', () => {
    const sheet = start({ pageSize: 2 }, '4', 'name');

    key(sheet, 'ArrowUp', { ctrlKey: true });
    expect(focusedId(sheet)).toBe('1:name');
  });

  it('scrolls an unmounted jump target into range', async () => {
    const sheet = start();
    const viewport = sheet.viewport();
    Object.defineProperty(viewport, 'scrollHeight', { configurable: true, value: 1000 });
    Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 100 });
    sheet.cell('4', 'name').closest('tr')?.setAttribute('data-row-id', '4');
    const real = viewport.querySelector.bind(viewport);
    vi.spyOn(viewport, 'querySelector').mockImplementation((selector: string) =>
      selector === 'td[data-cell-focused]' ? null : real(selector),
    );

    key(sheet, 'ArrowDown', { ctrlKey: true });
    await settle(80);

    expect(viewport.scrollTop).toBe(825);
  });

  it('gives up scrolling when nothing scrolls', async () => {
    const sheet = start();
    const viewport = sheet.viewport();
    const real = viewport.querySelector.bind(viewport);
    vi.spyOn(viewport, 'querySelector').mockImplementation((selector: string) =>
      selector === 'td[data-cell-focused]' ? null : real(selector),
    );

    key(sheet, 'ArrowDown', { ctrlKey: true });
    await settle();

    expect(viewport.scrollTop).toBe(0);
  });
});

describe('select all, escape and delete', () => {
  it('selects everything with Ctrl+A, but only in range mode', async () => {
    const sheet = start();
    expect(key(sheet, 'a', { ctrlKey: true })).toBe(false);
    expect(boundsText(sheet)).toBe('0-3/0-3');
    await settle();

    sheet.unmount();
    const single = start({ tableLayout: { cellSelectionMode: 'single' } });
    expect(key(single, 'A', { metaKey: true })).toBe(false);
    expect(boundsText(single)).toBe('0-0/0-0');
  });

  it('matches the select-all chord by key code and ignores AltGr', () => {
    const sheet = start();

    key(sheet, 'ф', { ctrlKey: true, altKey: true, code: 'KeyA' });
    expect(boundsText(sheet)).toBe('0-0/0-0');
    key(sheet, 'ф', { ctrlKey: true, code: 'KeyA' });
    expect(boundsText(sheet)).toBe('0-3/0-3');
  });

  it('clears the selection with Escape only while there is one', async () => {
    const sheet = start();
    await settle();

    expect(key(sheet, 'Escape')).toBe(false);
    await settle();
    expect(activeDescendant(sheet)).toBeNull();
    expect(key(sheet, 'Escape')).toBe(true);
  });

  it('clears cells with Delete or Backspace when changes are accepted', () => {
    const onCellsChange = vi.fn();
    const sheet = start({ onCellsChange });

    key(sheet, 'Delete');
    key(sheet, 'Backspace');
    expect(onCellsChange).toHaveBeenCalledTimes(2);

    focusCell(sheet, '1', 'note');
    expect(key(sheet, 'Delete')).toBe(false);
    expect(onCellsChange).toHaveBeenCalledTimes(2);
  });

  it('leaves Delete alone without a change handler', () => {
    const sheet = start();

    expect(key(sheet, 'Delete')).toBe(true);
  });

  it('ignores keys another handler consumed or a popup owns', () => {
    const sheet = start();
    const popup = document.createElement('dialog');
    sheet.viewport().appendChild(popup);

    fireEvent.keyDown(popup, { key: 'ArrowDown' });
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    event.preventDefault();
    act(() => void sheet.grid().dispatchEvent(event));

    expect(focusedId(sheet)).toBe('1:name');
  });
});

describe('Tab', () => {
  it('walks cells and releases focus at the edge', () => {
    const sheet = start();

    expect(key(sheet, 'Tab', { shiftKey: true })).toBe(true);
    expect(key(sheet, 'Tab')).toBe(false);
    expect(focusedId(sheet)).toBe('1:team');
    expect(key(sheet, 'Tab', { shiftKey: true })).toBe(false);
    expect(focusedId(sheet)).toBe('1:name');
  });
});

const controls: Columns = [
  { accessorKey: 'name', header: 'Name', cell: () => <button type="button">open</button> },
  { accessorKey: 'team', header: 'Team', cell: () => <input type="checkbox" aria-label="pick" /> },
  { accessorKey: 'note', header: 'Note' },
];

describe('cell content', () => {
  it('leaves a control its keys and hands focus back on Escape', () => {
    const sheet = start({ columns: controls });
    const button = query(sheet.cell('1', 'name'), 'button', HTMLButtonElement);
    button.focus();

    expect(fireEvent.keyDown(button, { key: 'ArrowDown' })).toBe(true);
    expect(fireEvent.keyDown(button, { key: 'Escape' })).toBe(false);
    expect(sheet.grid()).toHaveFocus();
    expect(focusedId(sheet)).toBe('1:name');
  });

  it('leaves Escape alone on a control outside any cell', () => {
    const sheet = start();
    const button = document.createElement('button');
    sheet.viewport().appendChild(button);

    expect(fireEvent.keyDown(button, { key: 'Escape' })).toBe(true);
  });

  it('toggles a checkbox with Space', () => {
    const sheet = start({ columns: controls }, '1', 'team');

    expect(key(sheet, ' ')).toBe(false);
    expect(query(sheet.cell('1', 'team'), 'input', HTMLInputElement).checked).toBe(true);
  });

  it('activates the cell control with Enter but never by typing', () => {
    const sheet = start({
      columns: [
        {
          accessorKey: 'name',
          header: 'Name',
          cell: () => (
            <button type="button" onClick={() => sheet.viewport().setAttribute('data-hit', '')}>
              go
            </button>
          ),
        },
      ],
    });

    key(sheet, 'x');
    expect(sheet.viewport()).not.toHaveAttribute('data-hit');
    expect(key(sheet, 'Enter')).toBe(false);
    expect(sheet.viewport()).toHaveAttribute('data-hit');
  });

  it('keeps Space from scrolling on a read-only cell', () => {
    const sheet = start({}, '1', 'note');

    expect(key(sheet, ' ')).toBe(false);
    act(() => sheet.table().resetCellSelection(true));
    expect(key(sheet, ' ')).toBe(true);
    expect(key(sheet, 'x')).toBe(true);
    expect(key(sheet, 'x', { ctrlKey: true, altKey: true })).toBe(true);
    expect(key(sheet, 'Shift')).toBe(true);
  });

  it('moves down with Enter when nothing can open', () => {
    const sheet = start({}, '1', 'note');

    expect(key(sheet, 'Enter')).toBe(false);
    expect(focusedId(sheet)).toBe('2:note');
    expect(key(sheet, 'F2')).toBe(true);
  });

  it('skips activation while the focused cell is not painted yet', () => {
    const sheet = start({ columns: controls }, '1', 'note');
    const real = sheet.viewport().querySelector.bind(sheet.viewport());
    vi.spyOn(sheet.viewport(), 'querySelector').mockImplementation((selector: string) =>
      selector === 'td[data-cell-focused]' ? null : real(selector),
    );

    expect(key(sheet, 'F2')).toBe(true);
  });

  it('hands editing to the consumer for columns without a control', () => {
    const onCellEditRequest = vi.fn();
    const sheet = start({
      onCellEditRequest,
      columns: [{ accessorKey: 'name', header: 'Name', meta: { cellEdit: {} } }],
    });

    expect(key(sheet, 'q')).toBe(false);

    expect(onCellEditRequest).toHaveBeenCalledWith({
      rowId: '1',
      columnId: 'name',
      row: PEOPLE.at(0),
      previousValue: 'Cara',
      initialText: 'q',
    });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('appended rows', () => {
  const appendRow = (
    <>
      <tr aria-hidden="true">
        <td>
          <button type="button">spacer</button>
        </td>
      </tr>
      <tr>
        <td>
          <button type="button">draft one</button>
        </td>
      </tr>
      <tr>
        <td>
          <button type="button">draft two</button>
        </td>
      </tr>
    </>
  );
  const press = (name: string, keyName: string): boolean =>
    fireEvent.keyDown(screen.getByRole('button', { name }), { key: keyName });

  it('walks into, through and back out of the appended region', () => {
    const sheet = start({ appendRow }, '4', 'name');

    expect(key(sheet, 'ArrowDown')).toBe(false);
    expect(screen.getByRole('button', { name: 'draft one' })).toHaveFocus();
    expect(press('draft one', 'ArrowDown')).toBe(false);
    expect(screen.getByRole('button', { name: 'draft two' })).toHaveFocus();
    expect(press('draft two', 'ArrowDown')).toBe(true);
    expect(press('draft two', 'x')).toBe(true);
    expect(press('draft two', 'ArrowUp')).toBe(false);
    expect(screen.getByRole('button', { name: 'draft one' })).toHaveFocus();
    expect(press('draft one', 'ArrowUp')).toBe(false);
    expect(sheet.grid()).toHaveFocus();
  });

  it('steps back into the grid when the row above cannot take focus', () => {
    const sheet = start({
      appendRow: (
        <>
          <tr>
            <td>no control</td>
          </tr>
          <tr>
            <td>
              <button type="button">only</button>
            </td>
          </tr>
        </>
      ),
    });

    expect(press('only', 'ArrowUp')).toBe(false);
    expect(sheet.grid()).toHaveFocus();
  });

  it('keeps keys native on a row that is not appended', () => {
    const sheet = start();
    const body = query(sheet.grid(), 'tbody', HTMLTableSectionElement);
    const detail = document.createElement('tr');
    body.insertBefore(detail, body.firstChild);

    expect(fireEvent.keyDown(detail, { key: 'ArrowDown' })).toBe(true);
    expect(focusedId(sheet)).toBe('1:name');
  });
});

describe('pinned columns', () => {
  it('keeps them clear of a scrolled-to cell', async () => {
    const sheet = start({
      pinnedColumns: { start: ['name'], end: ['note'] },
      tableLayout: { columnsPinnable: true },
      columns: COLUMNS,
    });
    const margins: string[] = [];
    for (const part of sheet.root.querySelectorAll<HTMLElement>('thead, td[data-last-col]'))
      part.style.position = 'sticky';
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      if (this.isConnected && sheet.root.contains(this) && this instanceof HTMLElement)
        margins.push(this.style.scrollMarginInline);
    });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(50);
    sheet.cell('1', 'name').style.insetInlineStart = '10px';

    key(sheet, 'ArrowRight');
    await settle();
    key(sheet, 'Home');
    await settle();

    expect(margins).toEqual(['60px 50px', '0px']);
    vi.restoreAllMocks();
  });
});
