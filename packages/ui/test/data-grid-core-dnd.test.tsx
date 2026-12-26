import { useDraggable, type Modifier } from '@dnd-kit/core';
import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from '@repo/ui/components/data-grid/data-grid';
import { DataGridTableDnd } from '@repo/ui/components/data-grid/data-grid-table-dnd';
import {
  DataGridTableDndRowHandle,
  DataGridTableDndRows,
} from '@repo/ui/components/data-grid/data-grid-table-dnd-rows';
import { useTable } from '@tanstack/react-table';
import { act, fireEvent, screen } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { renderToString } from 'react-dom/server';

import {
  all,
  bodyRows,
  COLUMNS,
  headCell,
  one,
  PEOPLE,
  renderGrid,
  type Columns,
  type GridProps,
  type Person,
} from './data-grid-core.fixtures';

const ORDER = ['name', 'team', 'age'];

/** Where the carried copy starts: over the row it was lifted from. */
const carry = { top: 50, height: 40 };

/** jsdom has no layout: rows stack 50 apart, cells sit 100 apart. */
const stubRects = () =>
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const row = this.closest('tr');
    const cell = this.closest('th, td');
    const y = row?.parentElement ? Array.from(row.parentElement.children).indexOf(row) * 50 : 0;
    const x = cell?.parentElement ? Array.from(cell.parentElement.children).indexOf(cell) * 100 : 0;
    if (!row && this.matches('table[aria-hidden], div:has(> table[aria-hidden])'))
      return new DOMRect(0, carry.top, 300, 40);
    if (!row) return new DOMRect(0, 0, 600, 400);
    const top = row.closest('thead') ? 0 : y + 50;
    return new DOMRect(x, top, cell ? 100 : 300, carry.height);
  });

const press = async (element: Element, code: string) => {
  await act(async () => {
    fireEvent.keyDown(element, { code });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

beforeEach(() => {
  carry.top = 50;
  carry.height = 40;
  stubRects();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.style.cursor = '';
});

const rowColumns: Columns = [
  { id: 'drag', header: '', cell: () => <DataGridTableDndRowHandle className="grip" /> },
  ...COLUMNS,
];

type RowProps = Partial<ComponentProps<typeof DataGridTableDndRows>>;

const rows = (props: RowProps = {}, grid: GridProps = {}): GridProps => ({
  columns: rowColumns,
  ...grid,
  children: <DataGridTableDndRows dataIds={['1', '2', '3']} handleDragEnd={() => {}} {...props} />,
});

const handle = (index = 0) => {
  const found = screen.getAllByRole('button', { name: 'Drag to reorder row' }).at(index);
  if (!found) throw new Error('no handle');
  return found;
};

const overlay = () => document.querySelector('table[aria-hidden]');
const indicator = () => document.querySelector('[data-slot="data-grid-table-row-drop-indicator"]');

describe('row drag', () => {
  it('carries a copy of the row and marks the seam it would land on', async () => {
    const onDragStart = vi.fn();
    const onDragMove = vi.fn();
    const onDragOver = vi.fn();
    const handleDragEnd = vi.fn();
    renderGrid(
      rows(
        {
          onDragStart,
          onDragMove,
          onDragOver,
          handleDragEnd,
          renderRowDecoration: ({ isDragging }) => <span>{isDragging ? 'held' : 'free'}</span>,
        },
        { tableLayout: { columnsResizable: true } },
      ),
    );
    const grip = handle();
    grip.focus();

    await press(grip, 'Space');
    expect(onDragStart).toHaveBeenCalledTimes(1);
    expect(document.body.style.cursor).toBe('grabbing');
    expect(one('[data-slot="data-grid-table-viewport"]')).toHaveClass('cursor-grabbing');
    expect(overlay()).toHaveStyle({ width: '400px' });
    expect(overlay()?.querySelectorAll('td')).toHaveLength(4);
    expect(bodyRows().at(0)).toHaveStyle({ opacity: '0.4' });
    expect(screen.getByText('held')).toBeInTheDocument();

    await press(grip, 'ArrowDown');
    expect(indicator()).toHaveAttribute('data-edge', 'bottom');
    expect(onDragMove).toHaveBeenCalled();
    expect(onDragOver).toHaveBeenCalled();

    await press(grip, 'Space');
    expect(handleDragEnd).toHaveBeenCalledTimes(1);
    expect(overlay()).toBeNull();
    expect(document.body.style.cursor).toBe('');
  });

  it('puts everything back when the drag is cancelled', async () => {
    const onDragCancel = vi.fn();
    const handleDragEnd = vi.fn();
    renderGrid(rows({ onDragCancel, handleDragEnd, dropIndicator: false }));
    const grip = handle();

    await press(grip, 'Space');
    await press(grip, 'ArrowDown');
    expect(indicator()).toBeNull();
    await press(grip, 'Escape');

    expect(onDragCancel).toHaveBeenCalledTimes(1);
    expect(handleDragEnd).not.toHaveBeenCalled();
    expect(overlay()).toBeNull();
  });

  it.each<[string, Modifier[] | undefined, string]>([
    ['keeps the row inside the grid', undefined, '0px'],
    [
      'leaves the sideways move to custom modifiers',
      [({ transform }) => ({ ...transform, x: 5000 })],
      '5000px',
    ],
  ])('%s', async (_label, modifiers, x) => {
    renderGrid(rows({ modifiers }));
    const grip = handle();

    await press(grip, 'Space');
    await press(grip, 'ArrowDown');

    expect(overlay()?.parentElement?.style.transform).toContain(`translate3d(${x}`);
    await press(grip, 'Escape');
  });

  it('marks the seam above when carried upwards', async () => {
    carry.top = 150;
    renderGrid(rows());
    const grip = handle(2);
    grip.focus();

    await press(grip, 'Space');
    await press(grip, 'ArrowUp');

    expect(indicator()).toHaveAttribute('data-edge', 'top');
    await press(grip, 'Escape');
  });

  it('falls back to column sizes for cells it could not measure', async () => {
    carry.height = 0;
    const grid = renderGrid(
      rows({}, { options: { initialState: { columnVisibility: { age: false } } } }),
    );
    const grip = handle();

    await press(grip, 'Space');
    act(() => grid.table().getColumn('age')?.toggleVisibility(true));

    const last = overlay()?.querySelector<HTMLElement>('td:last-child');
    expect(last?.style.width).toBe('150px');
    expect(last?.firstElementChild).toHaveClass('px-3');
    expect(overlay()?.querySelector<HTMLElement>('tr')?.style.height).toBe('');
    await press(grip, 'Escape');
  });

  it('ignores a draggable that is not one of its rows', async () => {
    const Stranger = () => {
      const { setNodeRef, listeners, attributes } = useDraggable({ id: 'stranger' });
      return (
        <button type="button" ref={setNodeRef} {...listeners} {...attributes}>
          stranger
        </button>
      );
    };
    renderGrid(rows({}, { columns: [{ id: 'x', header: '', cell: () => <Stranger /> }] }));
    const stranger = screen.getAllByRole('button', { name: 'stranger' }).at(0);
    if (!stranger) throw new Error('no stranger');

    await press(stranger, 'Space');

    expect(overlay()).toBeNull();
    await press(stranger, 'Escape');
  });

  it('draws skeleton, empty, pinned, footer and expanded rows', () => {
    const footerContent = (
      <tr>
        <td>foot</td>
      </tr>
    );
    const grid = renderGrid(
      rows(
        { footerContent },
        {
          isLoading: true,
          options: { initialState: { pagination: { pageIndex: 0, pageSize: 2 } } },
        },
      ),
    );
    expect(all('tbody tr')).toHaveLength(2);
    expect(screen.getByText('foot')).toBeInTheDocument();

    grid.update(rows({}, { data: [], tableLayout: { stripped: true } }));
    expect(screen.getByText('No data available')).toBeInTheDocument();
    grid.unmount();

    renderGrid(
      rows(
        {},
        {
          columns: [
            ...rowColumns,
            { id: 'detail', header: '', meta: { expandedContent: () => 'more' } },
          ],
          options: {
            getRowCanExpand: () => true,
            initialState: {
              expanded: { '1': true },
              columnPinning: { start: ['drag'], end: ['age'] },
            },
          },
          tableLayout: { columnsResizable: true, columnsPinnable: true, rowBorder: false },
        },
      ),
    );
    expect(screen.getByText('more')).toBeInTheDocument();
    expect(all('thead th[data-col-id]').at(-1)?.dataset.colId).toBe('age');
    expect(all('[data-slot="data-grid-table-resize-handle"]').length).toBeGreaterThan(0);
  });

  it('draws an end-pinned skeleton column after the filler', () => {
    renderGrid(
      rows(
        {},
        {
          isLoading: true,
          options: {
            initialState: {
              pagination: { pageIndex: 0, pageSize: 1 },
              columnPinning: { start: [], end: ['age'] },
            },
          },
          columns: rowColumns.map((column) => ({ ...column, meta: { skeleton: 'ghost' } })),
        },
      ),
    );

    expect(all('tbody td')).toHaveLength(4);
  });

  it('keeps the body still while a column resizes', () => {
    const grid = renderGrid(rows());

    act(() => grid.table().setColumnResizing((old) => ({ ...old, isResizingColumn: 'name' })));
    const before = bodyRows();
    act(() => grid.table().setSorting([{ id: 'name', desc: false }]));

    expect(bodyRows()).toEqual(before);
  });

  it('renders on the server without the overlay', () => {
    const Server = () => rows().children;
    vi.stubGlobal('document', undefined);

    const html = renderToString(
      <ServerGrid>
        <Server />
      </ServerGrid>,
    );

    expect(html).toContain('data-slot="data-grid-table"');
    expect(html).not.toContain('DndLiveRegion');
  });
});

const ServerGrid = ({ children }: { children: ReactNode }) => {
  const table = useTable<DataGridFeatures, Person>({
    features: dataGridFeatures,
    columns: rowColumns,
    data: PEOPLE,
    getRowId: (row: Person) => row.id,
  });
  return (
    <DataGrid table={table} recordCount={PEOPLE.length}>
      {children}
    </DataGrid>
  );
};

type ColumnProps = Partial<ComponentProps<typeof DataGridTableDnd>>;

const columns = (props: ColumnProps = {}, grid: GridProps = {}): GridProps => ({
  options: { initialState: { columnOrder: ORDER } },
  ...grid,
  children: <DataGridTableDnd handleDragEnd={() => {}} {...props} />,
});

const grips = () => screen.queryAllByRole('button', { name: 'Drag to reorder' });
const grip = (columnId: string) => {
  const found = headCell(columnId).querySelector('button');
  if (!found) throw new Error(`no grip on ${columnId}`);
  return found;
};

const move = async (from: string, key: string, times = 1) => {
  const button = grip(from);
  button.focus();
  await press(button, 'Space');
  for (const _ of Array.from({ length: times })) await press(button, key);
  await press(button, 'Space');
};

describe('column drag', () => {
  it('reports where a column was dropped', async () => {
    const handleDragEnd = vi.fn();
    renderGrid(columns({ handleDragEnd }));

    await move('name', 'ArrowRight');

    expect(handleDragEnd).toHaveBeenCalledTimes(1);
    expect(handleDragEnd.mock.calls.at(0)?.at(0)).toMatchObject({
      active: { id: 'name' },
      over: { id: 'team' },
    });
    expect(document.body.style.cursor).toBe('');
  });

  it('shows the column moving, then forgets a cancelled drag', async () => {
    const handleDragEnd = vi.fn();
    renderGrid(columns({ handleDragEnd }, { tableLayout: { columnsResizable: true } }));
    const button = grip('name');
    button.focus();

    await press(button, 'Space');
    expect(headCell('name')).toHaveStyle({ opacity: '0.8', zIndex: '1' });
    expect(button).toHaveClass('cursor-grabbing');
    expect(document.body.style.cursor).toBe('grabbing');
    expect(one('[data-slot="data-grid-table-viewport"]')).toHaveClass('cursor-grabbing');
    await press(button, 'Escape');

    expect(handleDragEnd).not.toHaveBeenCalled();
    expect(document.body.style.cursor).toBe('');
  });

  const spanned: Columns = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'team', header: 'Team', meta: { headerColSpan: 2 } },
    { accessorKey: 'age', header: 'Age' },
    { id: 'last', header: 'Last', accessorFn: () => 1 },
  ];
  const spannedGrid = (handleDragEnd: (event: object) => void) =>
    renderGrid(
      columns(
        { handleDragEnd },
        {
          columns: spanned,
          options: { initialState: { columnOrder: [...ORDER, 'last'] } },
        },
      ),
    );

  it.each([
    ['name', 'ArrowRight', 'age'],
    ['last', 'ArrowLeft', 'team'],
  ])('drops %s beside a span rather than inside it', async (from, key, over) => {
    const handleDragEnd = vi.fn();
    spannedGrid(handleDragEnd);

    await move(from, key);

    expect(handleDragEnd.mock.calls.at(0)?.at(0)).toMatchObject({ over: { id: over } });
  });

  it('leaves a drop that lands nowhere new alone', async () => {
    const handleDragEnd = vi.fn();
    renderGrid(columns({ handleDragEnd }));
    const button = grip('name');

    await press(button, 'Space');
    await press(button, 'Space');

    expect(handleDragEnd).toHaveBeenCalledTimes(1);
  });

  it('gives no grip to pinned, grouped, spanning or opted-out columns', () => {
    // A flag of this grid's own, which TanStack's column type does not declare.
    const optedOut = { accessorKey: 'team', header: 'Team', enableColumnOrdering: false };
    renderGrid(
      columns(
        {},
        {
          columns: [
            { id: 'g', header: 'g', columns: COLUMNS.slice(0, 1) },
            optedOut,
            { accessorKey: 'age', header: 'Age' },
          ],
          options: {
            initialState: { columnOrder: ORDER, columnPinning: { end: ['age'], start: [] } },
          },
          tableLayout: { columnsPinnable: true, columnsResizable: true },
        },
      ),
    );

    expect(grips()).toHaveLength(1);
    expect(headCell('age')).toHaveStyle({ position: 'sticky' });
    expect(all('tbody tr:first-child td').at(-1)).toHaveStyle({ position: 'sticky' });
  });

  it('draws skeleton, empty, footer and expanded rows', () => {
    const footerContent = (
      <tr>
        <td>foot</td>
      </tr>
    );
    const pinning = { columnOrder: ORDER, columnPinning: { start: [], end: ['age'] } };
    const grid = renderGrid(
      columns(
        { footerContent },
        {
          isLoading: true,
          options: { initialState: { ...pinning, pagination: { pageIndex: 0, pageSize: 2 } } },
          columns: COLUMNS.map((column) => ({ ...column, meta: { skeleton: 'ghost' } })),
        },
      ),
    );
    expect(all('tbody tr')).toHaveLength(2);
    expect(all('tbody tr:first-child td')).toHaveLength(3);
    expect(screen.getByText('foot')).toBeInTheDocument();

    grid.update(columns({}, { data: [], tableLayout: { stripped: true } }));
    expect(screen.getByText('No data available')).toBeInTheDocument();
    grid.unmount();

    renderGrid(
      columns(
        {},
        {
          columns: [
            ...COLUMNS,
            { id: 'detail', header: '', meta: { expandedContent: () => 'more' } },
          ],
          options: {
            getRowCanExpand: () => true,
            initialState: { ...pinning, expanded: { '1': true } },
          },
          tableLayout: { rowBorder: false },
        },
      ),
    );
    expect(screen.getByText('more')).toBeInTheDocument();
  });

  const scrollerDrag = async (key: string, direction: 'rtl' | 'ltr' = 'rtl') => {
    const style = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const computed = style(element);
      if (element.getAttribute('data-testid') !== 'scroller') return computed;
      Object.defineProperty(computed, 'direction', { value: direction });
      Object.defineProperty(computed, 'overflow', { value: 'auto' });
      return computed;
    });
    renderGrid({
      options: { initialState: { columnOrder: ORDER } },
      children: (
        <div data-testid="scroller">
          <DataGridTableDnd handleDragEnd={() => {}} />
        </div>
      ),
    });
    const scroller = screen.getByTestId('scroller');
    Object.defineProperties(scroller, {
      scrollWidth: { value: 1000 },
      clientWidth: { value: 200 },
      scrollLeft: { value: direction === 'rtl' ? -400 : 400, writable: true },
      scrollHeight: { value: 1000 },
      clientHeight: { value: 200 },
      scrollTop: { value: 400, writable: true },
    });
    const scrollTo = vi.fn<(options: ScrollToOptions) => void>();
    const scrollBy = vi.fn();
    Object.assign(scroller, { scrollTo, scrollBy });
    const button = grip('team');
    button.focus();
    await press(button, 'Space');
    await press(button, key);
    await press(button, 'Escape');
    return { scrollTo, scrollBy };
  };

  it.each(['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'])(
    'reads a right-to-left scroller as running from zero (%s)',
    async (key) => {
      const { scrollTo } = await scrollerDrag(key);

      for (const [options] of scrollTo.mock.calls) {
        if (options.left !== undefined) expect(options.behavior).toBe('instant');
      }
    },
  );

  it('reads a left-to-right scroller as it is', async () => {
    const { scrollTo } = await scrollerDrag('ArrowRight', 'ltr');

    for (const [options] of scrollTo.mock.calls) expect(options.behavior).toBe('smooth');
  });

  it('leaves the drop alone when the carried column was hidden on the way', async () => {
    const handleDragEnd = vi.fn();
    const grid = renderGrid(columns({ handleDragEnd }));
    const button = grip('name');
    button.focus();
    await press(button, 'Space');
    await press(button, 'ArrowRight');

    act(() => grid.table().getColumn('name')?.toggleVisibility(false));
    await press(document.body, 'Space');

    expect(handleDragEnd.mock.calls.at(0)?.at(0)).toMatchObject({ active: { id: 'name' } });
  });

  it('keeps a drop inside its own span as it is', async () => {
    const handleDragEnd = vi.fn();
    const defs = (headerColSpan: number): Columns => [
      { accessorKey: 'name', header: 'Name' },
      { accessorKey: 'team', header: 'Team', meta: { headerColSpan } },
      { accessorKey: 'age', header: 'Age' },
    ];
    const props = (headerColSpan: number) =>
      columns({ handleDragEnd }, { columns: defs(headerColSpan) });
    const grid = renderGrid(props(1));
    const button = grip('age');
    button.focus();
    await press(button, 'Space');
    await press(button, 'ArrowLeft');

    grid.update(props(2));
    await press(document.body, 'Space');

    expect(handleDragEnd.mock.calls.at(0)?.at(0)).toMatchObject({
      active: { id: 'age' },
      over: { id: 'team' },
    });
  });
});

describe('grouped rows', () => {
  it('spans the filler over every head row once', () => {
    renderGrid(
      rows(
        {},
        {
          columns: [{ id: 'g', header: 'g', columns: rowColumns }],
          tableLayout: { columnsResizable: true },
        },
      ),
    );

    expect(all('[data-slot="data-grid-table-fill-head-cell"]')).toHaveLength(1);
    expect(one('[data-slot="data-grid-table-fill-head-cell"]')).toHaveAttribute('rowspan', '2');
  });
});

describe('drops around a span', () => {
  const span = (order: string[], handleDragEnd: (event: object) => void) =>
    renderGrid(
      columns(
        { handleDragEnd },
        {
          columns: order.map((id) => ({
            id,
            header: id,
            accessorFn: () => id,
            ...(id === 'team' && { meta: { headerColSpan: 2 } }),
          })),
          options: { initialState: { columnOrder: order } },
        },
      ),
    );

  it('leaves a drop on a column outside every span', async () => {
    const handleDragEnd = vi.fn();
    span(['name', 'x', 'team', 'age'], handleDragEnd);

    await move('name', 'ArrowRight');

    expect(handleDragEnd.mock.calls.at(0)?.at(0)).toMatchObject({ over: { id: 'x' } });
  });

  it('leaves a drop already on the near edge of a span', async () => {
    const handleDragEnd = vi.fn();
    span(['team', 'age', 'name'], handleDragEnd);

    await move('name', 'ArrowLeft', 2);

    expect(handleDragEnd.mock.calls.at(0)?.at(0)).toMatchObject({ over: { id: 'team' } });
  });
});

describe('a column moving up a right-to-left scroller', () => {
  it('passes a vertical scroll through untouched', async () => {
    // Columns stacked 300 apart, so the next one is straight above.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const cell = this.closest('th, td');
      if (!cell?.parentElement) return new DOMRect(0, 0, 600, 2000);
      const index = Array.from(cell.parentElement.children).indexOf(cell);
      return new DOMRect(0, index * 300, 100, 40);
    });
    const style = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const computed = style(element);
      if (element.getAttribute('data-testid') !== 'scroller') return computed;
      Object.defineProperty(computed, 'direction', { value: 'rtl' });
      Object.defineProperty(computed, 'overflow', { value: 'auto' });
      return computed;
    });
    renderGrid({
      options: { initialState: { columnOrder: ORDER } },
      children: (
        <div data-testid="scroller">
          <DataGridTableDnd handleDragEnd={() => {}} />
        </div>
      ),
    });
    const scroller = screen.getByTestId('scroller');
    const scrollTo = vi.fn<(options: ScrollToOptions) => void>();
    Object.defineProperties(scroller, {
      scrollHeight: { value: 2000 },
      clientHeight: { value: 800 },
      scrollTop: { value: 400, writable: true },
    });
    Object.assign(scroller, { scrollTo, scrollBy: vi.fn() });
    const button = grip('age');
    button.focus();

    await press(button, 'Space');
    await press(button, 'ArrowUp');
    await press(button, 'Escape');

    expect(scrollTo).toHaveBeenCalledWith({ top: 100, behavior: 'smooth' });
  });
});
