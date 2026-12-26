import { useDataGrid } from '@repo/ui/components/data-grid/data-grid';
import { DataGridTableHeadRowCellResize } from '@repo/ui/components/data-grid/data-grid-table';
import { act, fireEvent } from '@testing-library/react';

import {
  all,
  COLUMNS,
  headCell,
  one,
  renderGrid,
  stubLayout,
  touch,
  type Columns,
  type GridProps,
  type Person,
} from './data-grid-core.fixtures';

const handle = (columnId: string) => {
  const found = headCell(columnId).querySelector<HTMLElement>(
    '[data-slot="data-grid-table-resize-handle"]',
  );
  if (!found) throw new Error(`no handle on ${columnId}`);
  return found;
};

const table = () => one<HTMLTableElement>('[data-slot="data-grid-table"]');
const viewport = () => one('[data-slot="data-grid-table-viewport"]');
const indicator = () => document.querySelector<HTMLElement>(
  '[data-slot="data-grid-table-resize-indicator"]',
);
const size = (columnId: string) => table().style.getPropertyValue(`--col-${columnId}-size`);

const groupSize = () =>
  table().style.getPropertyValue(`--header-${headCell('group').dataset.headerId}-size`);

const resizable: GridProps = { tableLayout: { columnsResizable: true } };
const live: GridProps = {
  tableLayout: { columnsResizable: true, columnsResizeMode: 'onChange' },
};

const press = (columnId: string, clientX: number, button = 0) =>
  fireEvent.mouseDown(handle(columnId), { clientX, button });
const move = (clientX: number) => fireEvent.mouseMove(document, { clientX });
const release = (clientX: number) => fireEvent.mouseUp(document, { clientX });

const finger = (identifier: number, clientX: number) => ({ identifier, clientX });

describe('column resizing, committed on release', () => {
  it('shows an indicator while dragging and writes the size at the end', () => {
    const grid = renderGrid(resizable);
    const state = () => grid.table().state.columnResizing;

    press('name', 100);
    expect(state().isResizingColumn).toBe('name');
    expect(document.body.style.cursor).toBe('col-resize');
    expect(handle('name')).toHaveClass('opacity-100');

    move(160);
    expect(state().deltaOffset).toBe(60);
    expect(indicator()?.style.transform).toBe('translateX(60px)');
    expect(grid.table().state.columnSizing).toEqual({});

    release(160);
    expect(grid.table().state.columnSizing).toEqual({ name: 210 });
    expect(state().isResizingColumn).toBe(false);
    expect(indicator()).toBeNull();
    expect(document.body.style.cursor).toBe('');
  });

  it('keeps the drag inside the column limits', () => {
    const columns: Columns = COLUMNS.map((column) => ({ ...column, minSize: 120, maxSize: 200 }));
    const grid = renderGrid({ ...resizable, columns });

    press('name', 500);
    move(0);
    release(0);
    expect(grid.table().state.columnSizing.name).toBe(120);

    press('name', 0);
    release(900);
    expect(grid.table().state.columnSizing.name).toBe(200);
  });

  it('leaves a column without limits, or without width, alone at the edges', () => {
    const columns: Columns = [
      { id: 'a', header: 'a', minSize: undefined, maxSize: undefined },
      { id: 'b', header: 'b', size: 0, minSize: 0 },
    ];
    const grid = renderGrid({ ...resizable, columns });

    press('a', 0);
    release(5000);
    expect(grid.table().state.columnSizing.a).toBe(5150);

    // A zero-width column has nothing to scale: it stays at zero rather than NaN.
    press('b', 0);
    release(10);
    expect(grid.table().state.columnSizing.b).toBe(0);
  });

  it('ignores other buttons and resets on double click', () => {
    const grid = renderGrid(resizable);

    press('name', 100, 2);
    expect(grid.table().state.columnResizing.isResizingColumn).toBe(false);

    press('name', 100);
    release(130);
    fireEvent.doubleClick(handle('name'));
    expect(grid.table().state.columnSizing).toEqual({});
  });

  it('follows one finger and ignores the others', () => {
    const grid = renderGrid(resizable);
    const sizing = () => grid.table().state.columnSizing;

    touch(handle('name'), 'touchstart', [finger(1, 100), finger(2, 0)]);
    expect(grid.table().state.columnResizing.isResizingColumn).toBe(false);

    touch(handle('name'), 'touchstart', [finger(7, 100)]);
    const moved = touch(document, 'touchmove', [finger(8, 900), finger(7, 120)]);
    expect(moved.defaultPrevented).toBe(true);
    expect(grid.table().state.columnResizing.deltaOffset).toBe(20);

    // The finger is only in `changedTouches`, then in neither.
    touch(document, 'touchmove', [], [finger(7, 130)], false);
    touch(document, 'touchmove', [finger(8, 900)]);
    expect(grid.table().state.columnResizing.deltaOffset).toBe(30);

    touch(document, 'touchend', [], [finger(8, 900)]);
    expect(sizing()).toEqual({});
    const ended = touch(document, 'touchend', [], [finger(7, 140)]);
    expect(ended.defaultPrevented).toBe(true);
    expect(sizing()).toEqual({ name: 190 });
  });

  it('commits the last position when a touch is cancelled', () => {
    const grid = renderGrid(resizable);

    touch(handle('name'), 'touchstart', [finger(1, 100)]);
    touch(document, 'touchmove', [finger(1, 110)]);
    touch(document, 'touchcancel', []);

    expect(grid.table().state.columnSizing).toEqual({ name: 160 });
  });

  it('accepts a release that cannot be cancelled', () => {
    const grid = renderGrid(resizable);

    touch(handle('name'), 'touchstart', [finger(1, 100)]);
    const ended = touch(document, 'touchend', [], [finger(1, 105)], false);

    expect(ended.defaultPrevented).toBe(false);
    expect(grid.table().state.columnSizing).toEqual({ name: 155 });
  });

  it('reads any finger when the touch that started has none', () => {
    const grid = renderGrid(resizable);

    // A start with no touch points has nothing to measure from.
    touch(handle('name'), 'touchstart', []);
    expect(grid.table().state.columnResizing.isResizingColumn).toBe(false);

    touch(handle('name'), 'touchstart', [], [finger(3, 100)]);
    expect(grid.table().state.columnResizing.isResizingColumn).toBe('name');
    touch(document, 'touchmove', [finger(9, 130)]);
    touch(document, 'touchmove', [], []);
    touch(document, 'touchend', [], []);
    touch(document, 'touchend', [], [finger(9, 150)]);

    expect(grid.table().state.columnSizing).toEqual({ name: 200 });
  });

  it('commits once when the window loses focus, and when the grid goes away', () => {
    const grid = renderGrid(resizable);

    press('name', 100);
    move(120);
    fireEvent.blur(window);
    release(400);
    expect(grid.table().state.columnSizing).toEqual({ name: 170 });

    // A second start on a handle ends the session it already held.
    press('name', 100);
    press('name', 100);
    touch(handle('name'), 'touchstart', [finger(1, 100)]);
    expect(grid.table().state.columnResizing.isResizingColumn).toBe('name');
    grid.unmount();
    expect(document.body.style.cursor).toBe('');
  });

  it('mirrors the drag in a right-to-left table and for an end-pinned column', () => {
    const rtl = renderGrid({ ...resizable, options: { columnResizeDirection: 'rtl' } });
    press('name', 100);
    move(60);
    expect(indicator()?.style.transform).toBe('translateX(-40px)');
    release(60);
    expect(rtl.table().state.columnSizing).toEqual({ name: 190 });
    rtl.unmount();

    const pinned = renderGrid({
      ...resizable,
      options: { initialState: { columnPinning: { start: [], end: ['age'] } } },
    });
    press('age', 100);
    move(60);
    release(60);
    expect(pinned.table().state.columnSizing).toEqual({ age: 190 });
  });

  it('anchors the indicator on the span that covers the resized column', () => {
    const columns: Columns = [
      { id: 'a', header: 'a', meta: { headerColSpan: 2 } },
      { id: 'b', header: 'b' },
      { id: 'c', header: 'c' },
    ];
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return new DOMRect(0, 0, this.getAttribute('data-col-id') === 'a' ? 300 : 40, 20);
    });
    renderGrid({ ...resizable, columns });

    press('a', 300);

    expect(indicator()?.style.left).toBe('300px');
    release(300);
    // A column no span covers keeps its own header cell as the anchor.
    press('c', 300);
    expect(indicator()?.style.left).toBe('40px');
    release(300);
    vi.restoreAllMocks();
  });

  it('falls back to the drag start, then to column sizes, without a header cell', () => {
    const grid = renderGrid({ ...resizable, tableLayout: { columnsResizable: true } });
    press('name', 100);
    headCell('name').removeAttribute('data-col-id');

    move(110);
    expect(indicator()?.style.left).toBe('0px');

    act(() => grid.table().setColumnResizing((old) => ({ ...old, startOffset: null })));
    expect(indicator()?.style.left).toBe('150px');
  });

  it('draws nothing for a column the table does not have', () => {
    const grid = renderGrid(resizable);

    act(() =>
      grid.table().setColumnResizing((old) => ({ ...old, isResizingColumn: 'ghost' })),
    );

    expect(indicator()?.style.left).toBe('');
  });

  it('treats a resize without a pointer offset as not having moved', () => {
    const grid = renderGrid(resizable);

    act(() =>
      grid.table().setColumnResizing((old) => ({
        ...old,
        isResizingColumn: 'name',
        deltaOffset: null,
      })),
    );

    expect(indicator()?.style.transform).toBe('translateX(0px)');
  });

  it('does not resize a column that cannot be resized', () => {
    const columns: Columns = [{ id: 'fixed', header: 'fixed', enableResizing: false }];
    renderGrid({ ...resizable, columns });

    expect(headCell('fixed').querySelector('[data-slot="data-grid-table-resize-handle"]')).toBeNull();
  });

  it('refuses a drag from a handle whose column stopped being resizable', () => {
    const grid = renderGrid(resizable);
    const stale = handle('name');
    const column = grid.table().getColumn('name');
    if (!column) throw new Error('no column');
    vi.spyOn(Object.getPrototypeOf(column), 'getCanResize').mockReturnValue(false);

    fireEvent.mouseDown(stale, { clientX: 100, button: 0 });

    expect(grid.table().state.columnResizing.isResizingColumn).toBe(false);
    vi.restoreAllMocks();
  });

  it('works from a handle outside a header cell', () => {
    const grid = renderGrid({
      ...resizable,
      children: <HandleOutsideTable />,
    });

    fireEvent.mouseDown(one('[data-slot="data-grid-table-resize-handle"]'), {
      clientX: 100,
      button: 0,
    });
    release(120);

    expect(grid.table().state.columnSizing).toEqual({ name: 170 });
  });
});

const HandleOutsideTable = () => {
  const { table } = useDataGrid<Person>();
  const header = table.getFlatHeaders().at(0);
  return header ? <DataGridTableHeadRowCellResize header={header} /> : null;
};

describe('column resizing, live', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('moves the size variables and widths without writing state per move', () => {
    stubLayout(600);
    const grid = renderGrid(live);
    // 450 of columns in a 600 box leaves 150 of filler.
    expect(viewport().style.getPropertyValue('--data-grid-fill-size')).toBe('150px');

    press('name', 100);
    move(150);

    expect(size('name')).toBe('200');
    expect(table().style.width).toBe('calc(500px + var(--data-grid-fill-size, 0px))');
    expect(viewport().style.width).toBe('calc(500px + var(--data-grid-fill-size, 0px))');
    expect(viewport().style.getPropertyValue('--data-grid-fill')).toBe('100');
    expect(grid.table().state.columnSizing).toEqual({});
    expect(indicator()).toBeNull();
    expect(handle('name')).toHaveClass('before:bg-primary');

    release(150);
    expect(grid.table().state.columnSizing).toEqual({ name: 200 });
  });

  it('leaves a viewport that sizes itself alone', () => {
    stubLayout(600);
    renderGrid(live);
    viewport().style.width = 'auto';

    press('name', 100);
    move(150);

    expect(viewport().style.width).toBe('auto');
    release(150);
  });

  it('keeps group and filling columns in step', () => {
    const columns: Columns = [
      {
        id: 'group',
        header: 'group',
        columns: [
          { id: 'a', header: 'a', meta: { fillWidth: true } },
          { id: 'b', header: 'b' },
        ],
      },
    ];
    stubLayout(600);
    renderGrid({ ...live, columns });

    press('a', 100);
    move(150);

    expect(size('a')).toBe('calc(200 + var(--data-grid-fill, 0))');
    expect(groupSize()).toBe('350');
    release(150);
  });

  it.each([
    ['plain', false],
    ['filling', true],
  ])('previews the reflow of an autoSize column (%s)', (_label, fillWidth) => {
    const columns: Columns = [
      { id: 'a', header: 'a', meta: { autoSize: true, fillWidth, headerColSpan: 1 } },
      {
        id: 'group',
        header: 'group',
        columns: [
          { id: 'b', header: 'b' },
          { id: 'c', header: 'c' },
        ],
      },
    ];
    stubLayout(600);
    const grid = renderGrid({ ...live, columns });
    // The first column absorbed the 150 of free space.
    expect(grid.table().state.columnSizing).toEqual({ a: 300 });

    press('b', 100);
    move(150);
    expect(size('a')).toBe(fillWidth ? 'calc(250 + var(--data-grid-fill, 0))' : '250');
    release(150);
    expect(grid.table().state.columnSizing).toEqual({ a: 250, b: 200, c: undefined });
  });

  it('counts the previewed width in the group that holds the autoSize column', () => {
    const columns: Columns = [
      {
        id: 'group',
        header: 'group',
        columns: [
          { id: 'a', header: 'a', meta: { autoSize: true } },
          { id: 'b', header: 'b' },
        ],
      },
      { id: 'c', header: 'c' },
    ];
    stubLayout(600);
    renderGrid({ ...live, columns });

    press('c', 100);
    move(150);

    expect(groupSize()).toBe('400');
    release(150);
  });

  it('leaves a dragged autoSize column to the user', () => {
    stubLayout(600);
    const grid = renderGrid({
      ...live,
      columns: [{ id: 'a', header: 'a', meta: { autoSize: true } }, ...COLUMNS.slice(1)],
    });

    press('a', 100);
    move(120);
    release(120);

    expect(grid.table().state.columnSizing).toEqual({ a: 320 });
  });

  it('shows the line for pinned and last columns while they resize', () => {
    renderGrid({
      ...live,
      options: { initialState: { columnPinning: { start: ['name'], end: [] } } },
    });

    press('name', 100);
    expect(handle('name')).toHaveClass('before:bg-primary', 'before:w-0.5');
    release(100);

    press('age', 100);
    expect(handle('age')).toHaveClass('before:end-0');
    release(100);
  });

  it('steps the live line out past a cell border', () => {
    renderGrid({
      tableLayout: {
        columnsResizable: true,
        columnsResizeMode: 'onChange',
        cellBorder: true,
      },
    });

    press('name', 100);
    expect(handle('name')).toHaveClass('before:end-[calc(--spacing(2)-1px)]');
    release(100);
    expect(all('[data-slot="data-grid-table-resize-handle"]')).toHaveLength(3);
  });
});
