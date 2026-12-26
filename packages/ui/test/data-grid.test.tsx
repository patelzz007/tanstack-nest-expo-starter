import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  useDataGrid,
  type DataGridFeatures,
  type DataGridProps,
} from '@repo/ui/components/data-grid/data-grid';
import {
  DataGridCellSelection,
  DataGridSelectionBar,
  invertDataGridCellsChange,
  parseDataGridClipboardText,
  serializeDataGridClipboardText,
  tileDataGridClipboardBlock,
} from '@repo/ui/components/data-grid/data-grid-cell-selection';
import { DataGridColumnFilter } from '@repo/ui/components/data-grid/data-grid-column-filter';
import { DataGridColumnHeader } from '@repo/ui/components/data-grid/data-grid-column-header';
import { DataGridColumnVisibility } from '@repo/ui/components/data-grid/data-grid-column-visibility';
import { mergeDataGridI18n } from '@repo/ui/components/data-grid/data-grid-i18n';
import { DataGridPagination } from '@repo/ui/components/data-grid/data-grid-pagination';
import { DataGridScrollArea } from '@repo/ui/components/data-grid/data-grid-scroll-area';
import {
  DataGridTable,
  DataGridTableRowExpand,
  DataGridTableRowPin,
  DataGridTableRowSelect,
  DataGridTableRowSelectAll,
} from '@repo/ui/components/data-grid/data-grid-table';
import { DataGridTableDnd } from '@repo/ui/components/data-grid/data-grid-table-dnd';
import {
  DataGridTableDndRowHandle,
  DataGridTableDndRows,
} from '@repo/ui/components/data-grid/data-grid-table-dnd-rows';
import { DataGridTableVirtual } from '@repo/ui/components/data-grid/data-grid-table-virtual';
import {
  columnGroupingFeature,
  createGroupedRowModel,
  tableFeatures,
  useTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode } from 'react';
import { z } from 'zod';

interface Person {
  id: string;
  name: string;
  team: string;
  age: number;
}

const NamedSchema = z.object({ name: z.string() });

const PEOPLE: Person[] = [
  { id: '1', name: 'Cara', team: 'ops', age: 41 },
  { id: '2', name: 'Abe', team: 'dev', age: 25 },
  { id: '3', name: 'Bo', team: 'dev', age: 33 },
];

type Columns = ColumnDef<DataGridFeatures, Person>[];

const header =
  (title: string, visibility = false): NonNullable<Columns[number]['header']> =>
  ({ column }) => <DataGridColumnHeader column={column} title={title} visibility={visibility} />;

const COLUMNS: Columns = [
  {
    accessorKey: 'name',
    header: header('Name', true),
    cell: (info) => info.row.original.name,
    meta: { headerTitle: 'Name' },
  },
  {
    accessorKey: 'team',
    header: header('Team'),
    cell: (info) => info.row.original.team,
    meta: { headerTitle: 'Team' },
  },
  {
    accessorKey: 'age',
    header: header('Age'),
    cell: (info) => info.row.original.age,
    meta: { headerTitle: 'Age' },
  },
];

interface GridProps extends Omit<DataGridProps<DataGridFeatures, Person>, 'table' | 'recordCount'> {
  data?: Person[];
  columns?: Columns;
  pageSize?: number;
  toolbar?: (table: ReturnType<typeof useTable<DataGridFeatures, Person>>) => ReactNode;
  body?: ReactNode;
}

const Grid = ({
  data = PEOPLE,
  columns = COLUMNS,
  pageSize = 10,
  toolbar,
  body,
  ...props
}: GridProps) => {
  const table = useTable({
    features: dataGridFeatures,
    columns,
    data,
    getRowId: (row: Person) => row.id,
    initialState: { pagination: { pageIndex: 0, pageSize } },
  });
  return (
    <DataGrid {...props} table={table} recordCount={data.length}>
      {toolbar?.(table)}
      <DataGridContainer>{body ?? <DataGridTable />}</DataGridContainer>
    </DataGrid>
  );
};

const bodyRows = () => Array.from(document.querySelectorAll<HTMLTableRowElement>('tbody tr'));
const column = (index: number) =>
  bodyRows().map((row) => row.querySelectorAll('td')[index]?.textContent);
const names = () => column(0);
const headings = () =>
  Array.from(document.querySelectorAll('thead th'), (cell) => cell.textContent).filter(
    (text) => text !== '',
  );
const menu = async (title: string) => {
  await userEvent.click(screen.getByRole('button', { name: title }));
  return screen.findByRole('menu');
};
const menuItem = (name: string | RegExp) => screen.getByRole('menuitem', { name });
const press = async (keys: string) => {
  await userEvent.keyboard(keys);
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
};

describe('DataGrid table', () => {
  it('renders headers and a row per record', () => {
    render(<Grid />);

    expect(headings()).toEqual(['Name', 'Team', 'Age']);
    expect(names()).toEqual(['Cara', 'Abe', 'Bo']);
  });

  it('requires a table', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<DataGrid recordCount={0} />)).toThrow('DataGrid requires a "table" prop');
    vi.restoreAllMocks();
  });

  it('shows the empty message, which can be replaced', () => {
    const { rerender } = render(<Grid data={[]} />);
    expect(screen.getByText('No data available')).toBeInTheDocument();

    rerender(<Grid data={[]} emptyMessage="Nobody here" />);
    expect(screen.getByText('Nobody here')).toBeInTheDocument();
  });

  it('draws the column skeletons instead of data while loading', () => {
    const columns: Columns = [
      { accessorKey: 'name', header: 'Name', meta: { skeleton: <span>ghost</span> } },
    ];
    render(<Grid isLoading columns={columns} pageSize={4} />);

    expect(screen.queryByText('Cara')).not.toBeInTheDocument();
    expect(screen.getAllByText('ghost')).toHaveLength(4);
  });

  it('reports row clicks and offers to add a row', async () => {
    const onRowClick = vi.fn();
    const onRowCreate = vi.fn();
    render(<Grid onRowClick={onRowClick} onRowCreate={onRowCreate} />);

    await userEvent.click(screen.getByText('Abe'));
    await userEvent.click(screen.getByRole('button', { name: /add row/i }));

    expect(onRowClick).toHaveBeenCalledExactlyOnceWith(PEOPLE.at(1));
    expect(onRowCreate).toHaveBeenCalledTimes(1);
  });

  it('selects rows and clears them from the selection bar', async () => {
    const onRowClick = vi.fn();
    const columns: Columns = [
      {
        id: 'select',
        header: () => <DataGridTableRowSelectAll />,
        cell: ({ row }) => <DataGridTableRowSelect row={row} />,
      },
      ...COLUMNS,
    ];
    const onClear = vi.fn();
    render(
      <Grid
        columns={columns}
        onRowClick={onRowClick}
        body={
          <>
            <DataGridTable />
            <DataGridSelectionBar onClear={onClear} />
          </>
        }
      />,
    );
    const [first] = screen.getAllByRole('checkbox', { name: 'Select row' });

    await userEvent.click(first ?? document.body);
    expect(screen.getByRole('checkbox', { name: 'Select all' })).toHaveAttribute(
      'aria-checked',
      'mixed',
    );
    expect(document.querySelector('[data-slot="data-grid-selection-bar"]')).toHaveTextContent('1');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(4);
    expect(onRowClick).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0);
    expect(onClear).toHaveBeenCalled();
  });

  it('pins a row to the top and unpins it', async () => {
    const columns: Columns = [
      ...COLUMNS,
      { id: 'pin', header: '', cell: ({ row }) => <DataGridTableRowPin row={row} /> },
    ];
    render(<Grid columns={columns} tableLayout={{ rowsPinnable: true }} />);

    await userEvent.click(
      screen.getAllByRole('button', { name: 'Pin row' }).at(2) ?? document.body,
    );
    expect(names()).toEqual(['Bo', 'Cara', 'Abe']);

    await userEvent.click(screen.getByRole('button', { name: 'Unpin row' }));
    expect(names()).toEqual(['Cara', 'Abe', 'Bo']);
  });

  it('expands a row to show its expanded content', async () => {
    const columns: Columns = [
      {
        id: 'expand',
        header: '',
        cell: ({ row }) => <DataGridTableRowExpand row={row} />,
        meta: {
          expandedContent: (person: object) => <p>details {NamedSchema.parse(person).name}</p>,
        },
      },
      ...COLUMNS,
    ];
    const ExpandGrid = () => {
      const table = useTable({
        features: dataGridFeatures,
        columns,
        data: PEOPLE,
        getRowCanExpand: () => true,
      });
      return (
        <DataGrid table={table} recordCount={3}>
          <DataGridTable />
        </DataGrid>
      );
    };
    render(<ExpandGrid />);

    await userEvent.click(
      screen.getAllByRole('button', { name: 'Expand row' }).at(1) ?? document.body,
    );

    expect(screen.getByText('details Abe')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Collapse row' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });
});

describe('DataGridColumnHeader', () => {
  it('cycles ascending, descending, unsorted when it is only a sort button', async () => {
    render(<Grid />);
    const age = screen.getByRole('button', { name: 'Age' });

    await userEvent.click(age);
    expect(column(2)).toEqual(['25', '33', '41']);
    await userEvent.click(screen.getByRole('button', { name: 'Age' }));
    expect(column(2)).toEqual(['41', '33', '25']);
    await userEvent.click(screen.getByRole('button', { name: 'Age' }));
    expect(column(2)).toEqual(['41', '25', '33']);
  });

  it('sorts from its menu when the header has controls', async () => {
    render(<Grid tableLayout={{ columnsPinnable: true }} />);

    await menu('Name');
    await userEvent.click(menuItem('Desc'));

    expect(names()).toEqual(['Cara', 'Bo', 'Abe']);
  });

  it('pins a column and unpins it from the header button', async () => {
    render(<Grid tableLayout={{ columnsPinnable: true }} />);

    await menu('Age');
    await userEvent.click(menuItem('Pin to left'));
    expect(headings()).toEqual(['Age', 'Name', 'Team']);

    await userEvent.click(screen.getByRole('button', { name: 'Unpin Age column' }));
    expect(headings()).toEqual(['Name', 'Team', 'Age']);
    expect(screen.getByRole('button', { name: 'Age' })).toHaveFocus();
  });

  it('moves a column past its neighbour and disables moves at the edges', async () => {
    render(<Grid tableLayout={{ columnsMovable: true }} />);

    await menu('Name');
    expect(menuItem('Move to left')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(menuItem('Move to right'));

    expect(headings()).toEqual(['Team', 'Name', 'Age']);
    expect(column(1)).toEqual(['Cara', 'Abe', 'Bo']);
  });

  it('hides a column from the columns submenu', async () => {
    render(<Grid tableLayout={{ columnsVisibility: true }} />);

    await menu('Name');
    await userEvent.click(menuItem('Columns'));
    await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Team' }));

    expect(headings()).toEqual(['Name', 'Age']);
  });

  it('takes its labels from i18n', async () => {
    render(
      <Grid tableLayout={{ columnsMovable: true }} i18n={{ labels: { sortAscending: 'Up' } }} />,
    );

    await menu('Name');

    expect(menuItem('Up')).toBeInTheDocument();
    expect(menuItem('Desc')).toBeInTheDocument();
    expect(mergeDataGridI18n().labels.sortAscending).toBe('Asc');
  });

  describe('with column grouping', () => {
    // The header part is typed against the base feature set, so the column is read
    // back from the grid's own table rather than passed through from the extended one.
    const GroupedHeader = ({ id }: { id: string }) => {
      const { table } = useDataGrid<Person>();
      const own = table.getColumn(id);
      return own ? <DataGridColumnHeader column={own} title={id} /> : null;
    };
    const features = tableFeatures({
      ...dataGridFeatures,
      columnGroupingFeature,
      groupedRowModel: createGroupedRowModel(),
    });
    const columns: ColumnDef<typeof features, Person>[] = ['name', 'team', 'age'].map((key) => ({
      id: key,
      accessorFn: (person: Person) => person.name,
      header: () => <GroupedHeader id={key} />,
    }));

    const Grouped = ({ mode }: { mode: false | 'reorder' }) => {
      const table = useTable({
        features,
        columns,
        data: PEOPLE,
        groupedColumnMode: mode,
        initialState: { grouping: ['age'] },
      });
      return (
        <DataGrid table={table} recordCount={3} tableLayout={{ columnsMovable: true }}>
          <DataGridTable />
        </DataGrid>
      );
    };

    const disabled = async (title: string) => {
      await menu(title);
      const state = ['Move to left', 'Move to right'].map(
        (label) => menuItem(label).getAttribute('aria-disabled') === 'true',
      );
      await userEvent.keyboard('{Escape}');
      return state;
    };

    it('neither moves a hoisted column nor treats it as a neighbour', async () => {
      render(<Grouped mode="reorder" />);

      expect(await disabled('age')).toEqual([true, true]);
      expect(await disabled('name')).toEqual([true, false]);
    });

    it('treats grouped columns normally when grouping does not reorder', async () => {
      render(<Grouped mode={false} />);

      expect(await disabled('age')).toEqual([false, true]);
      expect(await disabled('team')).toEqual([false, false]);
    });
  });
});

describe('DataGrid toolbar parts', () => {
  it('pages through records and changes the page size', async () => {
    render(
      <Grid
        pageSize={2}
        body={
          <>
            <DataGridTable />
            <DataGridPagination sizes={[2, 5]} />
          </>
        }
      />,
    );
    expect(screen.getByText('1 - 2 of 3')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Go to next page' }));
    expect(screen.getByText('3 - 3 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to page 2' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('button', { name: 'Go to next page' })).toBeDisabled();

    await userEvent.click(screen.getByRole('combobox', { name: 'Rows per page' }));
    await userEvent.click(await screen.findByRole('option', { name: '5' }));
    expect(names()).toHaveLength(3);
  });

  it('truncates a long page list and jumps through an ellipsis', async () => {
    const many = Array.from({ length: 50 }, (_, index) => ({
      id: String(index),
      name: `p${index}`,
      team: 't',
      age: index,
    }));
    render(
      <Grid
        data={many}
        pageSize={1}
        body={<DataGridPagination info="{from} to {to} / {count}" />}
      />,
    );

    expect(screen.getByRole('button', { name: 'Go to page 50' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Go to page 20' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to page 6' }));

    expect(screen.getByText('6 to 6 / 50')).toBeInTheDocument();
  });

  it('filters a column by faceted values', async () => {
    const columns: Columns = [
      ...COLUMNS.slice(0, 1),
      {
        accessorKey: 'team',
        header: 'Team',
        filterFn: (row, id, value: string[]) => value.includes(String(row.getValue(id))),
      },
    ];
    render(
      <Grid
        columns={columns}
        toolbar={(table) => (
          <DataGridColumnFilter
            column={table.getColumn('team')}
            title="Team filter"
            options={[
              { label: 'Developers', value: 'dev' },
              { label: 'Operations', value: 'ops' },
            ]}
          />
        )}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /team filter/i }));
    const developers = await screen.findByRole('button', { name: /developers/i });
    expect(developers).toHaveTextContent('2');
    await userEvent.click(developers);
    expect(names()).toEqual(['Abe', 'Bo']);

    await userEvent.type(screen.getByPlaceholderText('Team filter'), 'zzz');
    expect(screen.getByText('No results found.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(names()).toEqual(['Cara', 'Abe', 'Bo']);
  });

  it('toggles columns from the visibility menu', async () => {
    render(
      <Grid
        toolbar={(table) => (
          <DataGridColumnVisibility table={table} trigger={<button type="button">View</button>} />
        )}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'View' }));
    await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Age' }));

    expect(headings()).toEqual(['Name', 'Team']);
  });

  it('wraps the table in a scroll viewport', async () => {
    render(
      <Grid
        body={
          <DataGridScrollArea>
            <DataGridTable />
          </DataGridScrollArea>
        }
      />,
    );

    const viewport = document.querySelector('[data-slot="scroll-area-viewport"]');
    expect(viewport).toContainElement(screen.getByRole('table'));
    // The scrollbar sync runs in the next frame. Wait for it, so that it never races teardown.
    await act(() => new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve())));
  });
});

describe('sticky header scroll area', () => {
  it('measures its own vertical scrollbar in the frame after mounting', async () => {
    const { unmount } = render(
      <Grid
        tableLayout={{ headerSticky: true }}
        body={
          <DataGridScrollArea>
            <DataGridTable />
          </DataGridScrollArea>
        }
      />,
    );
    await act(() => new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve())));

    expect(screen.getByRole('table')).toBeInTheDocument();
    unmount();
  });
});

describe('cell selection', () => {
  const editable: Columns = [
    { accessorKey: 'name', header: 'Name', meta: { cellEdit: { control: 'text' } } },
    { accessorKey: 'team', header: 'Team', meta: { cellEdit: {} } },
  ];

  const Sheet = (props: Partial<GridProps>) => (
    <Grid
      columns={editable}
      tableLayout={{ cellSelection: true }}
      body={
        <>
          <DataGridScrollArea>
            <DataGridTable />
          </DataGridScrollArea>
          <DataGridCellSelection />
        </>
      }
      {...props}
    />
  );

  it('round-trips clipboard text, quoting what needs it', () => {
    const grid = [
      ['a\tb', 'say "hi"'],
      ['line\nbreak', ''],
    ];

    expect(parseDataGridClipboardText(serializeDataGridClipboardText(grid))).toEqual(grid);
    expect(parseDataGridClipboardText('1\t2\r\n3\t4\r\n')).toEqual([
      ['1', '2'],
      ['3', '4'],
    ]);
  });

  it('tiles a block over a larger region', () => {
    expect(tileDataGridClipboardBlock([['x']], 2, 2)).toEqual([
      ['x', 'x'],
      ['x', 'x'],
    ]);
  });

  it('inverts a change batch for undo', () => {
    const change = {
      rowId: '1',
      columnId: 'name',
      row: PEOPLE.at(0) ?? {},
      previousValue: 'a',
      value: 'b',
    };

    expect(
      invertDataGridCellsChange({ source: 'edit', changes: [change], rejected: [] }).changes.at(0),
    ).toMatchObject({
      previousValue: 'b',
      value: 'a',
    });
  });

  it('extends a range with the keyboard and clears it in one batch', async () => {
    const onCellsChange = vi.fn();
    const onCellSelectionChange = vi.fn();
    render(<Sheet onCellsChange={onCellsChange} onCellSelectionChange={onCellSelectionChange} />);

    await userEvent.click(screen.getByText('Cara'));
    await userEvent.keyboard('{Shift>}{ArrowDown}{ArrowRight}{/Shift}');
    expect(onCellSelectionChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ visibleCellCount: 4 }),
    );
    await userEvent.keyboard('{Delete}');

    expect(onCellsChange).toHaveBeenCalledTimes(1);
    expect(onCellsChange.mock.calls.at(0)?.at(0)).toMatchObject({
      source: 'clear',
      changes: [
        { rowId: '1', columnId: 'name', previousValue: 'Cara', value: null },
        { rowId: '1', columnId: 'team', previousValue: 'ops', value: null },
        { rowId: '2', columnId: 'name', previousValue: 'Abe', value: null },
        { rowId: '2', columnId: 'team', previousValue: 'dev', value: null },
      ],
    });
  });

  it('edits a cell in place and commits with Enter', async () => {
    const onCellsChange = vi.fn();
    render(<Sheet onCellsChange={onCellsChange} />);

    await userEvent.click(screen.getByText('Cara'));
    await userEvent.keyboard('{F2}');
    const editor = await screen.findByRole('textbox');
    await userEvent.clear(editor);
    await userEvent.type(editor, 'Dee{Enter}');

    expect(onCellsChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        source: 'edit',
        changes: [expect.objectContaining({ rowId: '1', value: 'Dee' })],
      }),
    );
  });
});

describe('drag and drop tables', () => {
  beforeEach(() => {
    // jsdom has no layout: rows stack, cells sit side by side.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const row = this.closest('tr');
      const cell = this.closest('th, td');
      const y = row?.parentElement ? Array.from(row.parentElement.children).indexOf(row) * 50 : 0;
      const x = cell?.parentElement
        ? Array.from(cell.parentElement.children).indexOf(cell) * 100
        : 0;
      // The drag overlay's wrapper starts over the first body row, where the carried row was.
      if (!row && this.matches('table[aria-hidden], div:has(> table[aria-hidden])'))
        return new DOMRect(0, 50, 300, 40);
      if (!row) return new DOMRect(0, 0, 600, 400);
      const top = row.closest('thead') ? 0 : y + 50;
      return new DOMRect(x, top, cell ? 100 : 300, 40);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('reports a row dropped on another from its keyboard handle', async () => {
    const handleDragEnd = vi.fn();
    const columns: Columns = [
      { id: 'drag', header: '', cell: () => <DataGridTableDndRowHandle /> },
      ...COLUMNS,
    ];
    render(
      <Grid
        columns={columns}
        tableLayout={{ rowsDraggable: true }}
        body={<DataGridTableDndRows dataIds={['1', '2', '3']} handleDragEnd={handleDragEnd} />}
      />,
    );
    const [first] = screen.getAllByRole('button', { name: 'Drag to reorder row' });

    first?.focus();
    await press('[Space]');
    await press('[ArrowDown]');
    await press('[Space]');

    expect(handleDragEnd).toHaveBeenCalledTimes(1);
    expect(handleDragEnd.mock.calls.at(0)?.at(0)).toMatchObject({
      active: { id: '1' },
      over: { id: '2' },
    });
  });

  it('renders an inert handle outside a sortable row or when disabled', () => {
    const columns: Columns = [
      {
        id: 'drag',
        header: '',
        cell: () => <DataGridTableDndRowHandle disabled disabledLabel="Sorted" />,
      },
    ];
    render(<Grid columns={columns} />);

    screen
      .getAllByRole('button', { name: 'Sorted' })
      .forEach((handle) => expect(handle).toBeDisabled());
  });

  it('offers a drag handle on every draggable column header', () => {
    const DndGrid = () => {
      const table = useTable({
        features: dataGridFeatures,
        columns: COLUMNS,
        data: PEOPLE,
        initialState: { columnOrder: ['name', 'team', 'age'] },
      });
      return (
        <DataGrid table={table} recordCount={3} tableLayout={{ columnsDraggable: true }}>
          <DataGridTableDnd handleDragEnd={() => {}} />
        </DataGrid>
      );
    };
    render(<DndGrid />);

    expect(screen.getAllByRole('button', { name: 'Drag to reorder' })).toHaveLength(3);
    expect(names()).toEqual(['Cara', 'Abe', 'Bo']);
  });
});

describe('virtual table', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200);
  });
  afterEach(() => vi.restoreAllMocks());

  const many = Array.from({ length: 500 }, (_, index) => ({
    id: String(index),
    name: `person ${index}`,
    team: 't',
    age: index,
  }));

  it('mounts only the rows near the viewport', () => {
    render(
      <Grid
        data={many}
        pageSize={500}
        body={<DataGridTableVirtual height={200} overscan={2} estimateSize={40} />}
      />,
    );

    expect(screen.getByText('person 0')).toBeInTheDocument();
    expect(screen.queryByText('person 400')).not.toBeInTheDocument();
    expect(within(screen.getByRole('table')).getAllByRole('row').length).toBeLessThan(40);
  });

  it('asks for more rows when the end is in view', async () => {
    const onFetchMore = vi.fn();
    render(<Grid body={<DataGridTableVirtual height={200} onFetchMore={onFetchMore} hasMore />} />);

    await vi.waitFor(() => expect(onFetchMore).toHaveBeenCalled());
  });
});
