import { useDataGrid } from '@repo/ui/components/data-grid/data-grid';
import {
  DataGridTable,
  DataGridTableBodyRow,
  DataGridTableEmpty,
  DataGridTableFootRow,
  DataGridTableFootRowCell,
  DataGridTableHeader,
  DataGridTableHeadRowCellResize,
  DataGridTableLoader,
  DataGridTableRowExpand,
  DataGridTableRowPin,
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
  DataGridTableViewport,
  getDataGridScrollAreaViewport,
  getDataGridTreeIndentStyle,
  renderDataGridTableHeadCellContent,
} from '@repo/ui/components/data-grid/data-grid-table';
import { act, fireEvent, screen } from '@testing-library/react';
import { createRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import {
  all,
  bodyRows,
  COLUMNS,
  headCell,
  one,
  renderGrid,
  rowCells,
  stubLayout,
  type Columns,
  type GridProps,
  type Person,
} from './data-grid-core.fixtures';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const pinned = (start: string[], end: string[]) => ({
  initialState: { columnPinning: { start, end } },
});

const GROUPED: Columns = [
  { id: 'who', header: 'Who', columns: COLUMNS.slice(0, 2) },
  ...COLUMNS.slice(2),
];

const rowStatus = (person: Person) => {
  if (person.id === '1') return 'new';
  return person.id === '2' ? 'dirty' : 'deleted';
};

describe('layout options', () => {
  it('puts borders, backgrounds and class names where each option asks', () => {
    renderGrid({
      tableLayout: {
        dense: true,
        cellBorder: true,
        headerBackground: true,
        headerSticky: true,
        footerBackground: true,
        rowRounded: true,
        stripped: true,
        width: 'auto',
      },
      tableClassNames: { edgeCell: 'edge', bodyRow: 'body-row' },
      children: (
        <DataGridTable
          footerContent={
            <DataGridTableFootRow>
              <DataGridTableFootRowCell colSpan={3} className="total">
                3 people
              </DataGridTableFootRowCell>
            </DataGridTableFootRow>
          }
        />
      ),
    });

    expect(headCell('name')).toHaveClass('bg-muted', 'border-e', 'h-8', 'px-2', 'edge');
    expect(one('thead')).toHaveClass('sticky');
    expect(one('table')).toHaveClass('table-auto');
    expect(one('tbody[data-slot="data-grid-table-body"]')).toHaveClass(
      '[&_td:first-child]:rounded-l-lg',
    );
    expect(one('[data-slot="data-grid-table-body-spacer"]')).toBeInTheDocument();
    expect(bodyRows().at(0)).toHaveClass('body-row', 'odd:bg-muted/90');
    expect(rowCells('1').at(0)).toHaveClass('px-2', 'py-1.5', 'border-e', 'edge');
    expect(screen.getByText('3 people')).toHaveClass('total', 'border-e', 'py-1.5', 'bg-muted/40');
    expect(one('[data-slot="data-grid-table-foot-row"]')).toHaveClass('*:last:border-e-0');
  });

  it('can leave the header, row borders and footer chrome out', () => {
    renderGrid({
      tableLayout: { rowBorder: false, headerBorder: false },
      children: (
        <DataGridTable
          footerContent={
            <DataGridTableFootRow>
              <DataGridTableFootRowCell>f</DataGridTableFootRowCell>
            </DataGridTableFootRow>
          }
        />
      ),
    });
    expect(one('[data-slot="data-grid-table-body-spacer"]')).toBeInTheDocument();
    expect(one('tfoot')).not.toHaveClass('[&>tr:first-child>td]:border-t');
  });

  it('renders no header when asked', () => {
    renderGrid({ children: <DataGridTable renderHeader={false} /> });

    expect(all('thead')).toHaveLength(0);
    expect(bodyRows()).toHaveLength(3);
  });

  it('renders the header on its own', () => {
    renderGrid({
      tableLayout: { columnsResizable: true },
      children: <DataGridTableHeader />,
    });

    expect(all('thead th[data-col-id]')).toHaveLength(3);
    expect(all('[data-slot="data-grid-table-resize-handle"]')).toHaveLength(3);
    expect(bodyRows()).toHaveLength(0);
  });

  it('sizes columns itself when fixed and not resizable', () => {
    renderGrid();

    expect(all('col').map((col) => col.style.width)).toEqual(['150px', '150px', '150px']);
    expect(headCell('name').style.width).toBe('150px');
  });
});

describe('pinned and resizable columns', () => {
  it('sticks pinned cells to their edges and closes the gap with a filler', () => {
    renderGrid({
      options: pinned(['name'], ['age']),
      tableLayout: { columnsResizable: true, columnsPinnable: true, cellBorder: true },
    });

    expect(headCell('name')).toHaveStyle({ position: 'sticky', insetInlineStart: '0px' });
    expect(headCell('name')).toHaveAttribute('data-outer-pinned-col', 'start');
    expect(headCell('name')).toHaveAttribute('data-last-col', 'start');
    expect(headCell('age')).toHaveStyle({ insetInlineEnd: '0px' });
    expect(headCell('age')).toHaveAttribute('data-outer-pinned-col', 'end');
    expect(headCell('age')).toHaveAttribute('data-last-col', 'end');
    expect(rowCells('1').map((cell) => cell.getAttribute('data-slot'))).toEqual([
      null,
      null,
      'data-grid-table-fill-body-cell',
      null,
    ]);
    expect(rowCells('1').at(0)).toHaveAttribute('data-last-col', 'start');
    expect(rowCells('1').at(-1)).toHaveAttribute('data-last-col', 'end');
    expect(one('[data-slot="data-grid-table-fill-col"]').nextElementSibling).not.toBeNull();
  });

  it('keeps the last center border when nothing else draws the seam', () => {
    renderGrid({
      options: pinned([], ['age']),
      tableLayout: { columnsResizable: true, cellBorder: true },
    });

    expect(headCell('team')).not.toHaveClass('border-e-0');
    expect(rowCells('1').at(1)).not.toHaveClass('border-e-0');
  });

  it('pins both axes of a pinned head cell under a sticky header', () => {
    renderGrid({
      options: pinned(['name'], []),
      tableLayout: { columnsPinnable: true, headerSticky: true },
    });

    expect(headCell('name')).toHaveStyle({ top: '0px', position: 'sticky' });
  });

  it('gives a pinned column that cannot be unpinned no sticky styles', () => {
    renderGrid({
      columns: [{ ...COLUMNS.at(0), id: 'name', header: 'Name', enablePinning: false }],
      options: pinned(['name'], []),
      tableLayout: { columnsPinnable: true },
    });

    expect(headCell('name').style.position).toBe('');
  });

  it('lets a filling column take the free space, collapsing the filler', () => {
    renderGrid({
      columns: [
        { id: 'a', header: 'a', meta: { fillWidth: true } },
        { id: 'b', header: 'b' },
      ],
      tableLayout: { columnsResizable: true },
      children: (
        <DataGridTable
          footerContent={
            <DataGridTableFootRow>
              <DataGridTableFootRowCell>f</DataGridTableFootRowCell>
            </DataGridTableFootRow>
          }
        />
      ),
    });

    const fillers = [
      'data-grid-table-fill-col',
      'data-grid-table-fill-head-cell',
      'data-grid-table-fill-body-cell',
      'data-grid-table-fill-foot-cell',
    ].map((slot) => one(`[data-slot="${slot}"]`).style.width);
    expect(fillers).toEqual(['0px', '0px', '0px', '0px']);
    expect(one('table').style.getPropertyValue('--col-a-size')).toBe(
      'calc(150 + var(--data-grid-fill, 0))',
    );
  });

  it('drops its fill variables when resizing is switched off', () => {
    stubLayout(600);
    const grid = renderGrid({ tableLayout: { columnsResizable: true } });
    const view = one('[data-slot="data-grid-table-viewport"]');
    expect(view.style.getPropertyValue('--data-grid-fill-size')).toBe('150px');

    grid.update({ tableLayout: { columnsResizable: false } });

    expect(view.style.getPropertyValue('--data-grid-fill-size')).toBe('');
    expect(all('[data-slot="data-grid-table-fill-col"]')).toHaveLength(0);
  });

  it('measures once without a ResizeObserver', () => {
    stubLayout(600);
    vi.stubGlobal('ResizeObserver', undefined);
    renderGrid({ tableLayout: { columnsResizable: true }, data: [] });

    expect(
      one('[data-slot="data-grid-table-viewport"]').style.getPropertyValue('--data-grid-fill-size'),
    ).toBe('150px');
  });

  it('hands the viewport node to a ref of either kind', () => {
    const object = createRef<HTMLDivElement>();
    const callback = vi.fn();
    renderGrid({
      children: (
        <>
          <DataGridTableViewport viewportRef={object}>a</DataGridTableViewport>
          <DataGridTableViewport viewportRef={callback}>b</DataGridTableViewport>
        </>
      ),
    });

    expect(object.current).toHaveTextContent('a');
    expect(callback).toHaveBeenCalledWith(expect.any(HTMLDivElement));
  });
});

describe('grouped, merged and spanning headers', () => {
  it('draws a rule under a group and bands the leaf row', () => {
    renderGrid({ columns: GROUPED, tableLayout: { headerBorder: true } });

    const group = headCell('who');
    expect(group).toHaveAttribute('data-group', 'true');
    expect(group).toHaveAttribute('colspan', '2');
    expect(group).toHaveClass('border-b-transparent');
    expect(group.querySelector('[data-slot="data-grid-table-head-group-rule"]')).toHaveClass(
      '-bottom-px',
      'inset-x-3',
    );
    expect(headCell('age')).toHaveAttribute('data-merged', 'true');
    expect(
      headCell('name').querySelector('[data-slot="data-grid-table-head-cell-band"]'),
    ).toHaveClass('h-[calc(--spacing(10)-1px)]');
  });

  it.each([
    [true, true, 'h-[calc(--spacing(8)-1px)]'],
    [true, false, 'h-8'],
    [false, false, 'h-10'],
  ])('sizes the band (dense %s, header border %s)', (dense, headerBorder, height) => {
    renderGrid({ columns: GROUPED, tableLayout: { dense, headerBorder } });

    expect(
      headCell('name').querySelector('[data-slot="data-grid-table-head-cell-band"]'),
    ).toHaveClass(height);
    expect(one('[data-slot="data-grid-table-head-group-rule"]')).toHaveClass(
      headerBorder ? '-bottom-px' : 'bottom-0',
    );
  });

  it('uses a border instead of a rule when columns have lines', () => {
    renderGrid({ columns: GROUPED, tableLayout: { cellBorder: true } });

    expect(headCell('who')).toHaveClass('border-b');
    expect(headCell('age')).toHaveClass('border-e-0');
    expect(all('[data-slot="data-grid-table-head-group-rule"]')).toHaveLength(0);
  });

  it.each([
    // A resizable group has its own handle, so it draws no extra divider.
    { layout: { columnsResizable: true }, enableGroup: true, divider: null },
    { layout: { columnsResizable: true }, enableGroup: false, divider: 'end-0' },
    { layout: { columnsResizable: true, cellBorder: true }, enableGroup: false, divider: null },
  ])('continues the leaf divider through the group (%o)', ({ layout, enableGroup, divider }) => {
    renderGrid({
      columns: [
        { ...GROUPED.at(0), header: 'Who', id: 'who', enableResizing: enableGroup },
        ...GROUPED.slice(1),
      ],
      tableLayout: layout,
    });

    const line = headCell('who').querySelector('[data-slot="data-grid-table-head-divider"]');
    if (divider) expect(line).toHaveClass(divider);
    else expect(line).toBeNull();
  });

  const fixedGroup: Columns = [
    { id: 'who', header: 'Who', enableResizing: false, columns: COLUMNS.slice(0, 2) },
    ...COLUMNS.slice(2),
  ];

  it.each([
    { start: [], end: ['name', 'team'], pinnable: false, divider: 'start-0' },
    { start: [], end: ['name', 'team'], pinnable: true, divider: null },
    { start: ['name', 'team'], end: [], pinnable: false, divider: 'end-0' },
    { start: ['name', 'team'], end: [], pinnable: true, divider: null },
    { start: [], end: ['age'], pinnable: true, divider: null },
  ])('picks the divider of a pinned group (%o)', ({ start, end, pinnable, divider }) => {
    renderGrid({
      columns: fixedGroup,
      options: pinned(start, end),
      tableLayout: { columnsResizable: true, columnsPinnable: pinnable },
    });

    const line = headCell('who').querySelector('[data-slot="data-grid-table-head-divider"]');
    if (divider) expect(line).toHaveClass(divider);
    else expect(line).toBeNull();
  });

  it('draws no divider where the group ends the table', () => {
    renderGrid({
      columns: [{ id: 'who', header: 'Who', enableResizing: false, columns: COLUMNS }],
      tableLayout: { columnsResizable: true },
    });

    expect(all('[data-slot="data-grid-table-head-divider"]')).toHaveLength(0);
  });

  it('sticks a pinned group to the edge leaf of its family', () => {
    renderGrid({
      columns: fixedGroup,
      options: pinned([], ['name', 'team']),
      tableLayout: { columnsPinnable: true },
    });

    expect(headCell('who')).toHaveStyle({ position: 'sticky', width: '300px' });
  });

  const spanning: Columns = [
    { id: 'name', header: 'Name', meta: { headerColSpan: 2 } },
    { id: 'team', header: 'Team' },
    { id: 'age', header: 'Age' },
  ];

  it('spans a header across its siblings and resizes through the last one', () => {
    const grid = renderGrid({ columns: spanning, tableLayout: { columnsResizable: true } });

    const span = headCell('name');
    expect(span).toHaveAttribute('data-span', '2');
    expect(span.style.width).toContain('var(--header-name-size) + var(--header-team-size)');
    expect(all('thead th[data-col-id]')).toHaveLength(2);

    const resizer = span.querySelector('[data-slot="data-grid-table-resize-handle"]');
    if (!resizer) throw new Error('no handle');
    fireEvent.mouseDown(resizer, { clientX: 0, button: 0 });
    expect(grid.table().state.columnResizing.isResizingColumn).toBe('team');
    fireEvent.mouseUp(document, { clientX: 0 });
  });

  it('resizes an end-pinned span through its owner', () => {
    renderGrid({
      columns: spanning,
      options: pinned([], ['name', 'team']),
      tableLayout: { columnsResizable: true, columnsPinnable: true },
    });

    expect(headCell('name').style.position).toBe('sticky');
    expect(headCell('name').style.width).toContain('--header-team-size');
  });

  it('ends a merged run where the row span differs', () => {
    renderGrid({
      columns: [
        { id: 'a', header: 'a', meta: { headerColSpan: 2 } },
        { id: 'b', header: 'b' },
        { id: 'g', header: 'g', columns: [{ id: 'c', header: 'c' }] },
      ],
    });

    expect(headCell('a')).toHaveAttribute('data-span', '2');
    expect(all('thead th[data-col-id]').map((cell) => cell.dataset.colId)).toEqual(['a', 'g', 'c']);
  });

  it('announces column indexes and header row under cell selection', () => {
    renderGrid({ tableLayout: { cellSelection: true } });

    expect(headCell('team')).toHaveAttribute('aria-colindex', '2');
    expect(one('thead tr')).toHaveAttribute('aria-rowindex', '1');
  });

  it('announces the sort direction', () => {
    const grid = renderGrid({
      columns: [...COLUMNS, { id: 'x', header: 'x', enableSorting: false }],
    });
    expect(headCell('name')).toHaveAttribute('aria-sort', 'none');
    expect(headCell('x')).not.toHaveAttribute('aria-sort');

    act(() => grid.table().getColumn('name')?.toggleSorting(false));
    expect(headCell('name')).toHaveAttribute('aria-sort', 'ascending');
    act(() => grid.table().getColumn('name')?.toggleSorting(true));
    expect(headCell('name')).toHaveAttribute('aria-sort', 'descending');
  });
});

describe('body states', () => {
  it('draws skeleton rows with the same pinning as the data', () => {
    renderGrid({
      isLoading: true,
      columns: COLUMNS.map((column) => ({
        ...column,
        meta: { skeleton: 'ghost', cellClassName: 'ghost-cell' },
      })),
      options: {
        initialState: {
          columnPinning: { start: ['name'], end: ['age'] },
          pagination: { pageIndex: 0, pageSize: 2 },
        },
      },
      tableLayout: {
        dense: true,
        columnsResizable: true,
        columnsPinnable: true,
        cellBorder: true,
        stripped: true,
      },
      tableClassNames: { edgeCell: 'edge' },
      onRowClick: () => {},
    });

    const cells = all('tbody tr:first-child td');
    expect(cells).toHaveLength(4);
    expect(cells.at(0)).toHaveClass('ghost-cell', 'px-2', 'edge', 'truncate', 'border-e');
    expect(cells.at(0)).toHaveAttribute('data-last-col', 'start');
    expect(cells.at(3)).toHaveAttribute('data-last-col', 'end');
    expect(one('tbody tr')).toHaveClass('cursor-pointer', 'odd:bg-muted/90');
  });

  it('draws plain skeleton rows', () => {
    renderGrid({
      isLoading: true,
      options: { initialState: { pagination: { pageIndex: 0, pageSize: 2 } } },
      tableLayout: { columnsResizable: true },
    });

    expect(all('tbody tr:first-child td')).toHaveLength(4);
    expect(one('tbody tr')).toHaveClass('[&:not(:last-child)>td]:border-b');
  });

  it('keeps the center border of a skeleton row beside an unaffordanced end pin', () => {
    renderGrid({
      isLoading: true,
      options: {
        initialState: {
          columnPinning: { start: [], end: ['age'] },
          pagination: { pageIndex: 0, pageSize: 1 },
        },
      },
      tableLayout: { columnsResizable: true, cellBorder: true },
    });

    expect(all('tbody tr:first-child td').at(1)).not.toHaveClass('border-e-0');
  });

  it.each([
    [false, 3],
    [true, 4],
  ])('spins across every column (resizable %s)', (columnsResizable, colSpan) => {
    renderGrid({
      isLoading: true,
      loadingMode: 'spinner',
      tableLayout: { columnsResizable },
    });

    expect(screen.getByText('Loading...').closest('td')).toHaveAttribute(
      'colspan',
      String(colSpan),
    );
  });

  it('spins with a message of the consumer', () => {
    renderGrid({ isLoading: true, loadingMode: 'spinner', loadingMessage: 'Hold on' });

    expect(screen.getByText('Hold on')).toBeInTheDocument();
  });

  it('offers a floating loader', () => {
    const { update } = renderGrid({ children: <DataGridTableLoader /> });
    expect(screen.getByText('Loading...')).toBeInTheDocument();

    update({ children: <DataGridTableLoader />, loadingMessage: 'Fetching' });
    expect(screen.getByText('Fetching')).toBeInTheDocument();
  });

  it('centres the empty message in an overflowing scroll viewport', () => {
    const layout = stubLayout(300);
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(() => 900);
    const grid = renderGrid({ data: [], tableLayout: { columnsResizable: true } });
    const message = one('[data-slot="data-grid-table-empty"]');
    expect(message.style.width).toBe('300px');
    expect(message.closest('td')).toHaveAttribute('colspan', '4');

    layout.resize(900);
    expect(message.style.width).toBe('');
    grid.unmount();
    expect(layout.observers.size).toBe(0);
  });

  it('measures the empty message against a surrounding scroll area', () => {
    stubLayout(300);
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(() => 900);
    renderGrid({
      data: [],
      children: (
        <div data-slot="scroll-area-viewport">
          <DataGridTable />
        </div>
      ),
    });

    expect(one('[data-slot="data-grid-table-empty"]').style.width).toBe('300px');
  });

  it('leaves the empty message unsized without a viewport or an observer', () => {
    stubLayout(300);
    const bare = renderGrid({ data: [], children: <BareEmpty /> });
    expect(one('[data-slot="data-grid-table-empty"]').style.width).toBe('');
    bare.unmount();

    vi.stubGlobal('ResizeObserver', undefined);
    renderGrid({ data: [] });
    expect(one('[data-slot="data-grid-table-empty"]').style.width).toBe('');
  });

  it('spans one cell when every column is hidden', () => {
    renderGrid({
      data: [],
      options: { initialState: { columnVisibility: { name: false, team: false, age: false } } },
    });

    expect(one('tbody td')).toHaveAttribute('colspan', '1');
  });
});

const BareEmpty = () => (
  <table>
    <tbody>
      <DataGridTableEmpty />
    </tbody>
  </table>
);

describe('rows', () => {
  it('marks status, striping and pinned chrome', () => {
    renderGrid({
      getRowStatus: rowStatus,
      getCellStatus: (_person, columnId) => (columnId === 'name' ? 'invalid' : undefined),
      tableLayout: { rowsPinnable: true, columnsPinnable: true, cellBorder: true },
      tableClassNames: {
        rowNew: 'is-new',
        rowDirty: 'is-dirty',
        rowDeleted: 'is-deleted',
        rowPinned: 'is-pinned',
      },
      options: {
        enableRowSelection: true,
        initialState: {
          rowSelection: { '2': true },
          rowPinning: { top: ['1'], bottom: ['3'] },
        },
      },
    });

    const [first, second, third] = bodyRows();
    expect(first).toHaveClass('is-new', 'is-pinned', 'bg-muted/30');
    expect(first).toHaveAttribute('data-row-pinned-boundary', 'top');
    expect(second).toHaveClass('is-dirty');
    expect(second).toHaveAttribute('data-state', 'selected');
    expect(third).toHaveClass('is-deleted');
    expect(third).toHaveAttribute('data-row-pinned-boundary', 'bottom');
    expect(rowCells('1').at(0)).toHaveAttribute('data-cell-status', 'invalid');
  });

  it.each([
    { top: ['1', '2', '3'], bottom: [], boundaries: [null, null, null] },
    { top: [], bottom: ['1', '2', '3'], boundaries: [null, null, null] },
    { top: ['1'], bottom: ['2', '3'], boundaries: ['top', 'bottom', null] },
  ])('marks a boundary only between sections (%o)', ({ top, bottom, boundaries }) => {
    renderGrid({
      tableLayout: { rowsPinnable: true },
      options: { initialState: { rowPinning: { top, bottom } } },
    });

    expect(bodyRows().map((row) => row.getAttribute('data-row-pinned-boundary'))).toEqual(
      boundaries,
    );
  });

  it('stripes virtual rows by their index', () => {
    renderGrid({ tableLayout: { stripped: true }, children: <StripedRows /> });

    expect(bodyRows().map((row) => row.classList.contains('bg-muted/90'))).toEqual([true, false]);
  });

  it('pins and unpins through the pin button without clicking the row', () => {
    const onRowClick = vi.fn();
    renderGrid({
      onRowClick,
      tableLayout: { rowsPinnable: true },
      columns: [{ id: 'pin', header: '', cell: ({ row }) => <DataGridTableRowPin row={row} /> }],
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Pin row' }).at(0) ?? document.body);
    fireEvent.click(screen.getByRole('button', { name: 'Unpin row' }));

    expect(onRowClick).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Unpin row' })).toBeNull();
  });

  it('ignores clicks that arrive through a portal', () => {
    const onRowClick = vi.fn();
    renderGrid({
      onRowClick,
      tableLayout: { cellSelection: true },
      columns: [
        {
          id: 'menu',
          header: 'menu',
          cell: ({ row }) => createPortal(<b>portal {row.id}</b>, document.body),
        },
      ],
    });
    const item = screen.getByText('portal 1');

    fireEvent.mouseDown(item, { button: 0 });
    fireEvent.mouseOver(item);
    fireEvent.click(item);

    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('works inside a document without a window', () => {
    const onRowClick = vi.fn();
    const detached = document.implementation.createHTMLDocument('detached');
    const container = detached.body.appendChild(detached.createElement('div'));
    renderGrid({
      onRowClick,
      children: createPortal(<DataGridTable />, container),
    });

    const cell = container.querySelector('tbody td');
    if (!cell) throw new Error('no cell');
    act(() => {
      cell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onRowClick).toHaveBeenCalledTimes(1);
  });

  it('renders a row by hand with no drag styles', () => {
    renderGrid({ children: <StripedRows /> });

    expect(bodyRows().at(0)).not.toHaveAttribute('data-dragging');
  });
});

const StripedRows = () =>
  useDataGrid().render(({ table }) => (
    <table>
      <tbody>
        {table
          .getRowModel()
          .rows.slice(0, 2)
          .map((row, index) => (
            <DataGridTableBodyRow key={row.id} row={row} dataIndex={index * 1}>
              <td />
            </DataGridTableBodyRow>
          ))}
      </tbody>
    </table>
  ));

describe('tree and detail expansion', () => {
  const withToggle = (toggle: ReactNode = undefined, indent?: number): Columns => [
    {
      id: 'expand',
      header: '',
      cell: ({ row }) => (
        <DataGridTableRowExpand row={row} indent={indent} className="toggle">
          {toggle}
        </DataGridTableRowExpand>
      ),
    },
    ...COLUMNS,
  ];

  it('indents by depth and draws no detail row without a detail column', () => {
    renderGrid({
      columns: withToggle(<i>go</i>, 10),
      tableLayout: { dense: true },
      options: {
        getSubRows: (person: Person) =>
          person.id === '1' ? [{ id: '1a', name: 'Kid', team: 'ops', age: 1 }] : undefined,
      },
    });
    const toggle = screen.getByRole('button', { name: 'Expand row' });
    expect(toggle).toHaveClass('size-6');
    expect(toggle).toHaveTextContent('go');

    fireEvent.click(toggle);

    expect(all('tbody tr')).toHaveLength(4);
    const child = one('tr[data-depth="1"] [data-slot="data-grid-table-row-expand"]');
    expect(child.style.getPropertyValue('--data-grid-tree-padding')).toBe('10px');
  });

  it('spans the detail row over the filler column too', () => {
    renderGrid({
      columns: [
        ...withToggle(),
        { id: 'detail', header: '', meta: { expandedContent: () => 'more' } },
      ],
      tableLayout: { columnsResizable: true, rowBorder: false },
      options: { getRowCanExpand: () => true },
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Expand row' }).at(0) ?? document.body);

    expect(screen.getByText('more')).toHaveAttribute('colspan', '6');
  });

  it('indents 20 pixels a level by default', () => {
    const grid = renderGrid();
    const row = grid.table().getRowModel().rows.at(0);
    if (!row) throw new Error('no row');

    expect(getDataGridTreeIndentStyle(row)).toEqual({ '--data-grid-tree-padding': '0px' });
  });
});

describe('row selection', () => {
  const selectable: Columns = [
    {
      id: 'select',
      header: () => <DataGridTableRowSelectAll />,
      cell: ({ row }) => <DataGridTableRowSelect row={row} />,
    },
  ];
  const selectAll = () => screen.getByRole('checkbox', { name: 'Select all' });

  it('toggles every row and back', () => {
    const grid = renderGrid({ columns: selectable });

    fireEvent.click(selectAll());
    expect(grid.table().state.rowSelection).toEqual({ '1': true, '2': true, '3': true });
    expect(selectAll()).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(selectAll());
    expect(grid.table().state.rowSelection).toEqual({});
  });

  it('cannot select all while loading or with no records', () => {
    const grid = renderGrid({ columns: selectable, recordCount: 0 });
    expect(selectAll()).toHaveAttribute('aria-disabled', 'true');

    grid.update({ columns: selectable, isLoading: true, loadingMode: 'spinner' });
    expect(selectAll()).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('cell selection', () => {
  const cell = (rowId: string, index: number) => {
    const found = rowCells(rowId).at(index);
    if (!found) throw new Error('no cell');
    return found;
  };
  const selected = () => all('tbody td[aria-selected="true"]').map((item) => item.textContent);
  const controls: Columns = [
    ...COLUMNS,
    { id: 'action', header: 'Action', cell: () => <button type="button">act</button> },
    { id: 'locked', header: 'Locked', enableCellSelection: false, cell: () => <a>link</a> },
  ];
  const mount = (props: GridProps = {}) =>
    renderGrid({
      columns: controls,
      ...props,
      tableLayout: { cellSelection: true, ...props.tableLayout },
    });
  const down = (target: Element, init: object = {}) => {
    fireEvent.mouseDown(target, { button: 0, ...init });
    fireEvent.mouseUp(document);
  };

  it('announces a grid and drags out a range', () => {
    mount();
    expect(one('table')).toHaveAttribute('role', 'grid');
    expect(one('table')).toHaveAttribute('aria-multiselectable', 'true');
    expect(one('table')).toHaveAttribute('aria-rowcount', '4');
    expect(bodyRows().at(1)).toHaveAttribute('aria-rowindex', '3');

    fireEvent.mouseDown(cell('1', 0), { button: 0 });
    fireEvent.mouseEnter(cell('2', 1));
    fireEvent.mouseUp(document);

    expect(selected()).toEqual(['Cara', 'ops', 'Abe', 'dev']);
    expect(cell('1', 0).id).toMatch(/c-1-name$/);
  });

  it('ignores secondary buttons', () => {
    mount();

    fireEvent.mouseDown(cell('1', 0), { button: 2 });

    expect(selected()).toEqual([]);
  });

  it('starts from a control, and extends or adds with a modifier', () => {
    mount();
    const buttons = screen.getAllByRole('button', { name: 'act' });

    down(buttons.at(0) ?? document.body);
    expect(selected()).toEqual(['act']);

    down(cell('2', 0));
    down(buttons.at(2) ?? document.body, { shiftKey: true });
    expect(selected().length).toBeGreaterThan(1);
  });

  it('leaves a control in an unselectable column alone', () => {
    mount();

    down(screen.getAllByText('link').at(0) ?? document.body);
    down(screen.getAllByText('link').at(0) ?? document.body, { ctrlKey: true });

    expect(selected()).toEqual([]);
  });

  it('collapses every gesture to one cell in single mode', () => {
    mount({ tableLayout: { cellSelectionMode: 'single' } });
    expect(one('table')).not.toHaveAttribute('aria-multiselectable');

    down(cell('1', 0));
    down(cell('2', 1), { shiftKey: true });
    fireEvent.mouseEnter(cell('3', 2));
    expect(selected()).toEqual(['dev']);
    expect(one('td[data-cell-focused]')).toHaveTextContent('dev');

    down(screen.getAllByRole('button', { name: 'act' }).at(0) ?? document.body);
    expect(one('td[data-cell-focused]')).toHaveTextContent('act');
    down(cell('1', 4));
    expect(one('td[data-cell-focused]')).toHaveTextContent('act');
  });

  it.each([
    ['dot', 'rounded-full'],
    ['ring', 'border-2'],
    ['square', 'size-[5px]'],
  ] satisfies ['dot' | 'ring' | 'square', string][])(
    'draws the %s fill handle on the selection corner',
    (cellFillHandleVariant, expected) => {
      mount({
        tableLayout: { cellFillHandle: true, cellFillHandleVariant },
        tableClassNames: { cellFillHandle: 'mine' },
      });

      down(cell('1', 0));

      expect(one('[data-slot="data-grid-cell-fill-handle"]')).toHaveClass(expected, 'mine');
    },
  );

  it('truncates inside a wrapper so the selection chrome is not clipped', () => {
    mount({
      tableLayout: { columnsResizable: true, columnsPinnable: true, dense: true, cellBorder: true },
      options: pinned(['name'], ['locked']),
    });

    expect(cell('1', 0).firstElementChild).toHaveClass('truncate', '-mx-2');
    expect(cell('1', 0).style.contain).toBe('');
  });

  it('uses the roomier wrapper when not dense', () => {
    mount({ tableLayout: { columnsResizable: true } });

    expect(cell('1', 0).firstElementChild).toHaveClass('truncate', '-mx-3');
  });

  it('counts rows kept out of the record count', () => {
    mount({ recordCount: 1 });

    expect(one('table')).toHaveAttribute('aria-rowcount', '4');
  });
});

describe('adding a row', () => {
  const Draft = ({ keep }: { keep: boolean }) => <DataGridTable key={String(keep)} />;

  it.each([false, true])('hands focus to the grid when it unmounts (resizable %s)', (resizable) => {
    vi.useFakeTimers();
    const onRowCreate = vi.fn();
    const grid = renderGrid({
      onRowCreate,
      rowCreateLabel: 'New person',
      tableClassNames: { rowCreate: 'create' },
      tableLayout: { columnsResizable: resizable, dense: resizable },
      children: <Draft keep />,
    });
    const button = screen.getByRole('button', { name: 'New person' });
    expect(one('[data-slot="data-grid-table-add-row"]')).toHaveClass('create');
    const table = one<HTMLTableElement>('table');
    table.tabIndex = 0;
    button.focus();
    onRowCreate.mockImplementation(() => button.remove());

    fireEvent.click(button);
    act(() => vi.advanceTimersByTime(0));

    expect(table).toHaveFocus();
    grid.unmount();
  });

  it('keeps focus on a button that stays', () => {
    vi.useFakeTimers();
    renderGrid({ onRowCreate: () => {} });
    const button = screen.getByRole('button', { name: /add row/i });
    button.focus();

    fireEvent.click(button);
    act(() => vi.advanceTimersByTime(0));

    expect(button).toHaveFocus();
  });
});

describe('edges of composition', () => {
  const resizable = { columnsResizable: true };

  it('ignores a scroll viewport that belongs to the page, not to the grid', () => {
    const page = document.createElement('div');
    page.dataset.slot = 'scroll-area-viewport';
    const grid = page.appendChild(document.createElement('div'));
    grid.dataset.slot = 'data-grid';
    const inside = grid.appendChild(document.createElement('div'));
    const own = grid.appendChild(document.createElement('div'));
    own.dataset.slot = 'scroll-area-viewport';

    expect(getDataGridScrollAreaViewport(inside)).toBeNull();
    expect(getDataGridScrollAreaViewport(own.appendChild(document.createElement('div')))).toBe(own);
  });

  it('measures itself when it sits at the root of a shadow tree', () => {
    stubLayout(600);
    const root = document.body.appendChild(document.createElement('div')).attachShadow({
      mode: 'open',
    });
    renderGrid({
      tableLayout: resizable,
      children: createPortal(<DataGridTableViewport>x</DataGridTableViewport>, root),
    });

    const view = root.querySelector<HTMLElement>('[data-slot="data-grid-table-viewport"]');
    expect(view?.style.getPropertyValue('--data-grid-fill-size')).toBe('150px');
  });

  it('counts an end-pinned column as the first when nothing else is left', () => {
    renderGrid({
      options: pinned([], ['name', 'team', 'age']),
      tableClassNames: { edgeCell: 'edge' },
    });

    expect(headCell('name')).toHaveClass('edge');
  });

  it('fills the head with the background and keeps foot borders as the pins ask', () => {
    const footer = (
      <DataGridTableFootRow>
        <DataGridTableFootRowCell>f</DataGridTableFootRowCell>
      </DataGridTableFootRow>
    );
    const layout = { ...resizable, cellBorder: true, headerBackground: true };
    const stripped = '[&>td:has(+td[data-slot=data-grid-table-fill-foot-cell])]:border-e-0';
    const grid = renderGrid({
      options: pinned([], ['age']),
      tableLayout: layout,
      children: <DataGridTable footerContent={footer} />,
    });
    expect(one('[data-slot="data-grid-table-fill-head-cell"]')).toHaveClass('bg-muted');
    expect(one('[data-slot="data-grid-table-foot-row"]')).not.toHaveClass(stripped);

    grid.update({
      options: pinned([], ['age']),
      tableLayout: { ...layout, columnsPinnable: true },
      children: <DataGridTable footerContent={footer} />,
    });
    expect(one('[data-slot="data-grid-table-foot-row"]')).toHaveClass(stripped);
  });

  it('sizes end-pinned cols by width only when the layout is fixed', () => {
    renderGrid({ options: pinned([], ['age']), tableLayout: { width: 'auto' } });

    expect(all('col').map((col) => col.style.width)).toEqual(['', '', '']);
  });

  it('renders the standalone header with end pins and without a filler', () => {
    const grid = renderGrid({
      options: pinned([], ['age']),
      children: <DataGridTableHeader />,
    });
    expect(all('[data-slot="data-grid-table-fill-head-cell"]')).toHaveLength(0);

    grid.update({
      options: pinned([], ['age']),
      tableLayout: resizable,
      children: <DataGridTableHeader />,
    });
    expect(one('[data-slot="data-grid-table-fill-head-cell"]').nextElementSibling).toHaveAttribute(
      'data-col-id',
      'age',
    );
  });

  it('does not take focus from another control the create button left it on', () => {
    vi.useFakeTimers();
    const onRowCreate = vi.fn();
    renderGrid({
      onRowCreate,
      appendRow: (
        <tr>
          <td>
            <input aria-label="draft" />
          </td>
        </tr>
      ),
    });
    one('table').tabIndex = 0;
    const button = screen.getByRole('button', { name: /add row/i });
    onRowCreate.mockImplementation(() => {
      button.remove();
      screen.getByRole('textbox', { name: 'draft' }).focus();
    });

    fireEvent.click(button);
    act(() => vi.advanceTimersByTime(0));

    expect(screen.getByRole('textbox', { name: 'draft' })).toHaveFocus();
  });

  it('shows a parent with some selected children as indeterminate', () => {
    renderGrid({
      columns: [{ id: 's', header: '', cell: ({ row }) => <DataGridTableRowSelect row={row} /> }],
      options: {
        getSubRows: (person: Person) =>
          person.id === '1'
            ? [
                { id: '1a', name: 'a', team: 't', age: 1 },
                { id: '1b', name: 'b', team: 't', age: 2 },
              ]
            : undefined,
        initialState: { rowSelection: { '1a': true } },
      },
    });

    expect(screen.getAllByRole('checkbox').at(0)).toHaveAttribute('aria-checked', 'mixed');
  });

  it('observes only the viewport for an empty message with no table', () => {
    stubLayout(300);
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(() => 900);
    const viewport = document.body.appendChild(document.createElement('div'));
    viewport.dataset.slot = 'scroll-area-viewport';
    const body = viewport.appendChild(document.createElement('tbody'));

    renderGrid({ children: createPortal(<DataGridTableEmpty />, body) });

    expect(
      body.querySelector<HTMLElement>('[data-slot="data-grid-table-empty"]')?.style.width,
    ).toBe('300px');
    viewport.remove();
  });

  const Composed = () =>
    useDataGrid().render(({ table }) => {
      const header = table.getFlatHeaders().at(0);
      return header ? (
        <table>
          <thead>
            <tr>
              <th>
                <DataGridTableHeadRowCellResize header={header} />
              </th>
            </tr>
          </thead>
        </table>
      ) : null;
    });

  it('resizes live in a table composed without the viewport', () => {
    const grid = renderGrid({
      tableLayout: { ...resizable, columnsResizeMode: 'onChange' },
      children: <Composed />,
    });

    fireEvent.mouseDown(one('[data-slot="data-grid-table-resize-handle"]'), {
      button: 0,
      clientX: 0,
    });
    fireEvent.mouseMove(document, { clientX: 30 });

    expect(one('table').style.getPropertyValue('--col-name-size')).toBe('180');
    fireEvent.mouseUp(document, { clientX: 30 });
    expect(grid.table().state.columnSizing).toEqual({ name: 180 });
  });

  it('renders no content for a header merged into the cell above', () => {
    const nested: Columns = [
      {
        id: 'outer',
        header: 'o',
        columns: [{ id: 'inner', header: 'i', columns: COLUMNS.slice(0, 1) }],
      },
      ...COLUMNS.slice(2),
    ];
    const grid = renderGrid({ columns: nested });
    const covered = grid
      .table()
      .getHeaderGroups()
      .flatMap((group) => group.headers)
      .find((header) => header.rowSpan === 0 && header.isPlaceholder);
    if (!covered) throw new Error('no covered header');

    expect(renderDataGridTableHeadCellContent(covered)).toBeNull();
  });

  it.each([true, false])(
    'draws the indicator for a resize under way on mount (header %s)',
    (renderHeader) => {
      renderGrid({
        children: <DataGridTable renderHeader={renderHeader} />,
        tableLayout: resizable,
        options: {
          initialState: {
            columnResizing: {
              columnSizingStart: [['name', 150]],
              deltaOffset: 0,
              deltaPercentage: 0,
              isResizingColumn: 'name',
              startOffset: 0,
              startSize: 150,
            },
          },
        },
      });

      expect(one('[data-slot="data-grid-table-resize-indicator"]').lastElementChild).toHaveStyle({
        height: '6px',
      });
    },
  );
});
