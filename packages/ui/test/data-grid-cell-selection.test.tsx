import {
  DataGrid,
  dataGridFeatures,
  type DataGridFeatures,
} from '@repo/ui/components/data-grid/data-grid';
import {
  buildDataGridClearDetails,
  buildDataGridPasteDetails,
  DataGridSelectionBar,
  getDataGridActiveRegionGrid,
  getDataGridVisibleSelectedCellCount,
  invertDataGridCellsChange,
  parseDataGridClipboardText,
  serializeDataGridClipboardText,
  tileDataGridClipboardBlock,
} from '@repo/ui/components/data-grid/data-grid-cell-selection';
import { tableFeatures, useTable } from '@tanstack/react-table';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  COLUMNS,
  PEOPLE,
  renderSheet,
  selectRange,
  type Columns,
  type Person,
} from './data-grid-cell-selection.fixtures';

const rowIds = (details: { changes: { rowId: string; columnId: string }[] } | null): string[] =>
  details?.changes.map((change) => `${change.rowId}:${change.columnId}`) ?? [];

describe('clipboard text', () => {
  it('quotes delimiters and reads them back', () => {
    const grid = [
      ['a\tb', 'say "hi"'],
      ['line\nbreak', 'cr\rhere'],
      ['', 'plain'],
    ];

    expect(parseDataGridClipboardText(serializeDataGridClipboardText(grid))).toEqual(grid);
  });

  it('accepts bare CR, LF and a quote inside a bare field', () => {
    expect(parseDataGridClipboardText('a\rb\nc"d')).toEqual([['a'], ['b'], ['c"d']]);
  });

  it('drops only the final newline artifact', () => {
    expect(parseDataGridClipboardText('1\r\n')).toEqual([['1']]);
    expect(parseDataGridClipboardText('1\n\n')).toEqual([['1'], ['']]);
    expect(parseDataGridClipboardText('1\n\t')).toEqual([['1'], ['', '']]);
    expect(parseDataGridClipboardText('')).toEqual([['']]);
  });

  it('tiles cyclically and pads empty blocks', () => {
    expect(tileDataGridClipboardBlock([['a', 'b'], ['c']], 3, 3)).toEqual([
      ['a', 'b', 'a'],
      ['c', 'c', 'c'],
      ['a', 'b', 'a'],
    ]);
    expect(tileDataGridClipboardBlock([], 1, 2)).toEqual([['', '']]);
    expect(tileDataGridClipboardBlock([[]], 1, 1)).toEqual([['']]);
  });
});

describe('batch builders', () => {
  it('return nothing without a selection', () => {
    const sheet = renderSheet();

    expect(getDataGridActiveRegionGrid(sheet.table())).toBeNull();
    expect(buildDataGridClearDetails(sheet.table(), 'cut', true)).toBeNull();
    expect(buildDataGridClearDetails(sheet.table(), 'clear', false)).toBeNull();
    expect(buildDataGridPasteDetails(sheet.table(), [['x']])).toBeNull();
    expect(getDataGridVisibleSelectedCellCount(sheet.table(), null)).toBe(0);
  });

  it('formats the active region and clears writable cells only', () => {
    const sheet = renderSheet();
    selectRange(sheet, ['2', 'age'], ['3', 'note']);

    expect(getDataGridActiveRegionGrid(sheet.table())).toEqual([
      ['25y', 'b'],
      ['y', 'c'],
    ]);
    expect(buildDataGridClearDetails(sheet.table(), 'clear', false)?.changes).toMatchObject([
      { rowId: '2', columnId: 'age', previousValue: 25, value: 0 },
      { rowId: '3', columnId: 'age', previousValue: null, value: 0 },
    ]);
  });

  it('renders a missing value as empty text and clears nothing on read-only cells', () => {
    const columns: Columns = [
      { accessorKey: 'age', header: 'Age' },
      { accessorKey: 'note', header: 'Note', meta: { cellEdit: { editable: false } } },
    ];
    const sheet = renderSheet({ columns });
    selectRange(sheet, ['3', 'age'], ['3', 'note']);

    expect(getDataGridActiveRegionGrid(sheet.table())).toEqual([['', 'c']]);
    expect(buildDataGridClearDetails(sheet.table(), 'clear', false)).toBeNull();
  });

  it('asks a function-form editable about each row', () => {
    const columns: Columns = [
      {
        accessorKey: 'name',
        header: 'Name',
        meta: { cellEdit: { editable: (row: object) => row !== PEOPLE.at(0) } },
      },
    ];
    const sheet = renderSheet({ columns });
    selectRange(sheet, ['1', 'name'], ['2', 'name']);

    expect(rowIds(buildDataGridClearDetails(sheet.table(), 'clear', false))).toEqual(['2:name']);
  });

  it('skips columns that opt out of selection', () => {
    const columns: Columns = [
      ...COLUMNS.slice(0, 1),
      { accessorKey: 'team', header: 'Team', enableCellSelection: false },
      ...COLUMNS.slice(2),
    ];
    const sheet = renderSheet({ columns });
    selectRange(sheet, ['1', 'name'], ['1', 'age']);

    expect(getDataGridActiveRegionGrid(sheet.table())).toEqual([['Cara', '41y']]);
    expect(getDataGridVisibleSelectedCellCount(sheet.table(), null)).toBe(2);
    expect(rowIds(buildDataGridClearDetails(sheet.table(), 'clear', false))).toEqual([
      '1:name',
      '1:age',
    ]);
    const pasted = buildDataGridPasteDetails(sheet.table(), [['x', '7']]);
    expect(rowIds(pasted?.details ?? null)).toEqual(['1:name', '1:age']);
  });

  it('gives no paste region when the whole selection opted out', () => {
    const columns: Columns = [{ accessorKey: 'name', header: 'Name' }, ...COLUMNS.slice(1)];
    const sheet = renderSheet({ columns });
    selectRange(sheet, ['1', 'name'], ['1', 'name']);
    const bound = sheet.table().getCellSelectionBounds();
    vi.spyOn(sheet.table(), 'getCellSelectionBounds').mockReturnValue(bound);
    const [only] = sheet.table().getCenterVisibleLeafColumns();
    if (only) only.columnDef.enableCellSelection = false;

    expect(buildDataGridPasteDetails(sheet.table(), [['x']])).toBeNull();
    expect(buildDataGridPasteDetails(sheet.table(), [])).toBeNull();
  });

  it('fills, tiles, pastes once or clamps by block shape', () => {
    const sheet = renderSheet();
    selectRange(sheet, ['1', 'name'], ['2', 'team']);

    const single = buildDataGridPasteDetails(sheet.table(), [['z']]);
    expect(single?.details.changes).toHaveLength(4);

    const tiled = buildDataGridPasteDetails(sheet.table(), [['p', 'q']]);
    expect(tiled?.details.changes.map((change) => change.value)).toEqual(['p', 'q', 'p', 'q']);

    const once = buildDataGridPasteDetails(sheet.table(), [['1'], ['2'], ['3']]);
    expect(rowIds(once?.details ?? null)).toEqual(['1:name', '2:name', '3:name']);
    expect(once?.target).toEqual({
      startRowIndex: 0,
      endRowIndex: 2,
      rowCount: 3,
      startColumnIndex: 0,
      endColumnIndex: 0,
    });
  });

  it('rejects read-only and unparsable cells and drops columns past the edge', () => {
    const sheet = renderSheet();
    selectRange(sheet, ['4', 'age'], ['4', 'age']);

    const result = buildDataGridPasteDetails(sheet.table(), [['nope', 'n', 'past']]);

    expect(result?.details.changes).toEqual([]);
    expect(result?.details.rejected).toEqual([
      { rowId: '4', columnId: 'age', raw: 'nope', reason: 'invalid' },
      { rowId: '4', columnId: 'note', raw: 'n', reason: 'readonly' },
    ]);
    expect(result?.target).toMatchObject({ startColumnIndex: 2, endColumnIndex: 3, rowCount: 1 });
  });

  it('reports nothing when the viewport can show no target row', () => {
    const sheet = renderSheet({ pageSize: 2 });
    selectRange(sheet, ['3', 'name'], ['3', 'name']);

    expect(buildDataGridPasteDetails(sheet.table(), [['x']], sheet.viewport())).toBeNull();
    expect(getDataGridActiveRegionGrid(sheet.table(), sheet.viewport())).toBeNull();
    expect(buildDataGridClearDetails(sheet.table(), 'clear', false, sheet.viewport())).toBeNull();
    expect(getDataGridVisibleSelectedCellCount(sheet.table(), sheet.viewport())).toBe(0);
  });

  it('counts rows rendered outside the page slice and ignores blank row ids', () => {
    const sheet = renderSheet({ pageSize: 2 });
    const viewport = document.createElement('div');
    viewport.innerHTML =
      '<table><tbody><tr data-row-id="4"></tr><tr data-row-id=""></tr></tbody></table>';
    selectRange(sheet, ['1', 'name'], ['4', 'name']);

    expect(getDataGridActiveRegionGrid(sheet.table(), viewport)).toEqual([
      ['Cara'],
      ['Abe'],
      ['Di'],
    ]);
    expect(getDataGridVisibleSelectedCellCount(sheet.table(), viewport)).toBe(3);
  });

  it('takes the region around the focused cell as the active one', () => {
    const sheet = renderSheet();
    selectRange(sheet, ['4', 'note'], ['4', 'note']);
    act(() =>
      sheet
        .table()
        .selectCellRange(
          { anchorRowId: '1', anchorColumnId: 'name', focusRowId: '1', focusColumnId: 'name' },
          { mode: 'include' },
        ),
    );

    expect(getDataGridActiveRegionGrid(sheet.table())).toEqual([['Cara']]);

    act(() => sheet.table().setFocusedCell('2', 'team'));
    vi.spyOn(sheet.table(), 'getFocusedCell').mockReturnValue(undefined);
    expect(getDataGridActiveRegionGrid(sheet.table())).toEqual([['dev']]);
  });

  it('swaps values and drops rejections when inverting', () => {
    const [row] = PEOPLE;
    if (!row) throw new Error('no row');

    expect(
      invertDataGridCellsChange<Person>({
        source: 'edit',
        changes: [{ rowId: '1', columnId: 'name', row, previousValue: 'a', value: 'b' }],
        rejected: [{ rowId: '1', columnId: 'age', raw: 'x', reason: 'invalid' }],
      }),
    ).toEqual({
      source: 'edit',
      changes: [{ rowId: '1', columnId: 'name', row, previousValue: 'b', value: 'a' }],
      rejected: [],
    });
  });
});

describe('selection bar', () => {
  const Bar = ({
    selectable = true,
    ...props
  }: {
    selectable?: boolean;
    label?: (count: number) => string;
    onClear?: () => void;
  }) => {
    const table = useTable<DataGridFeatures, Person>({
      features: selectable ? dataGridFeatures : { ...tableFeatures({}), ...dataGridFeatures },
      columns: COLUMNS,
      data: PEOPLE,
      getRowId: (person: Person) => person.id,
    });
    return (
      <DataGrid table={table} recordCount={PEOPLE.length}>
        <button type="button" onClick={() => table.getRow('1').toggleSelected(true)}>
          pick
        </button>
        <DataGridSelectionBar {...props}>
          <span>bulk</span>
        </DataGridSelectionBar>
      </DataGrid>
    );
  };

  it('appears with a selection and clears it', async () => {
    const onClear = vi.fn();
    render(<Bar onClear={onClear} />);
    expect(screen.queryByText('bulk')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'pick' }));
    expect(screen.getByText('1 selected')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClear).toHaveBeenCalledOnce();
    expect(screen.queryByText('bulk')).not.toBeInTheDocument();
  });

  it('uses a custom label and clears without a callback', async () => {
    render(<Bar label={(count) => `${String(count)} rows`} />);

    await userEvent.click(screen.getByRole('button', { name: 'pick' }));
    expect(screen.getByText('1 rows')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByText('1 rows')).not.toBeInTheDocument();
  });

  it('renders nothing for a table without row selection', () => {
    const Bare = () => {
      const table = useTable({ features: tableFeatures({}), columns: [], data: [] });
      return (
        <DataGrid table={table} recordCount={0}>
          <DataGridSelectionBar />
        </DataGrid>
      );
    };
    render(<Bare />);

    expect(document.querySelector('[data-slot="data-grid-selection-bar"]')).toBeNull();
  });
});
