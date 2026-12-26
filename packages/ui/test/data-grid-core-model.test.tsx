import {
  DataGrid,
  DataGridContainer,
  getColumnHeaderLabel,
  getDataGridHeaderSpans,
  toDataGridDomId,
  useDataGrid,
  useDataGridAtom,
  type DataGridProps,
  type DataGridFeatures,
} from '@repo/ui/components/data-grid/data-grid';
import { DataGridTable } from '@repo/ui/components/data-grid/data-grid-table';
import { functionalUpdate } from '@tanstack/react-table';
import { act, render, renderHook, screen } from '@testing-library/react';

import {
  COLUMNS,
  PEOPLE,
  renderGrid,
  renderStableGrid,
  type Columns,
  type Options,
  type Person,
} from './data-grid-core.fixtures';

type GridLayout = NonNullable<DataGridProps<DataGridFeatures, Person>['tableLayout']>;

const leaf = (id: string, span?: number): Columns[number] => ({
  id,
  header: id,
  accessorFn: () => id,
  ...(span === undefined ? {} : { meta: { headerColSpan: span } }),
});

const spanIds = (grid: ReturnType<typeof renderGrid>) =>
  Array.from(getDataGridHeaderSpans(grid.table()), ([owner, covered]) => [
    owner,
    covered.map((column) => column.id),
  ]);

describe('column header labels', () => {
  it('prefers the title, then a string header, then the id', () => {
    const grid = renderGrid({
      columns: [
        { id: 'a', header: 'Header A', meta: { headerTitle: 'Title A' } },
        { id: 'b', header: 'Header B' },
        { id: 'c', header: () => 'rendered' },
      ],
    });

    expect(grid.table().getAllColumns().map(getColumnHeaderLabel)).toEqual([
      'Title A',
      'Header B',
      'c',
    ]);
  });
});

describe('header spans', () => {
  it('covers the following siblings, skipping hidden ones', () => {
    const grid = renderGrid({
      columns: [leaf('a', 3), leaf('b', 4), leaf('c'), leaf('d')],
      options: { initialState: { columnVisibility: { b: false } } },
    });

    expect(spanIds(grid)).toEqual([['a', ['c']]]);
  });

  it('ends a span where pinning separates the siblings', () => {
    const grid = renderGrid({
      columns: [leaf('a', 3), leaf('b'), leaf('c')],
      options: { initialState: { columnPinning: { start: [], end: ['c'] } } },
    });

    expect(spanIds(grid)).toEqual([['a', ['b']]]);
  });

  it('ignores spans of one and spans with nothing left to cover', () => {
    const grid = renderGrid({ columns: [leaf('a', 1), leaf('b', 2)] });

    expect(spanIds(grid)).toEqual([]);
  });

  it('stays inside the parent group', () => {
    const grid = renderGrid({
      columns: [{ id: 'g', header: 'G', columns: [leaf('a', 2), leaf('b')] }, leaf('c')],
    });

    expect(spanIds(grid)).toEqual([['a', ['b']]]);
  });
});

describe('DOM ids', () => {
  it('encodes every character a DOM id cannot carry', () => {
    expect(toDataGridDomId('a b"é')).toBe('a_32_b_34__233_');
  });
});

describe('context', () => {
  it('cannot be read outside a grid', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(() => useDataGrid())).toThrow('useDataGrid must be used within');
    vi.restoreAllMocks();
  });

  it('serves the latest labels, record count and loading state', () => {
    const grid = renderGrid({ recordCount: 3 });
    expect(grid.context().isLoading).toBe(false);

    grid.update({ recordCount: 9, isLoading: true, i18n: { labels: { empty: 'void' } } });

    expect(grid.context().recordCount).toBe(9);
    expect(grid.context().isLoading).toBe(true);
    expect(grid.context().i18n.labels.empty).toBe('void');
    expect(grid.context().props.recordCount).toBe(9);
  });

  it('publishes again when a layout option changes, not on an equal plain object', () => {
    const grid = renderGrid({ tableClassNames: { base: 'x' } });
    const first = grid.context();

    grid.update({ tableClassNames: { base: 'x' } });
    expect(grid.context()).toBe(first);

    grid.update({ tableClassNames: { base: 'y' } });
    expect(grid.context()).not.toBe(first);
  });

  it('publishes a new prop node for a consumer whose table options hold still', () => {
    const message = <b>one</b>;
    const grid = renderStableGrid({}, { emptyMessage: message });
    const first = grid.context();

    grid.update({ emptyMessage: message });
    expect(grid.context()).toBe(first);

    grid.update({ emptyMessage: <b>two</b> });
    expect(grid.context()).not.toBe(first);
  });

  it('keeps inline callbacks fresh without republishing for a consumer that does not memoize', () => {
    const first = vi.fn();
    const second = vi.fn();
    const grid = renderGrid({ onRowClick: first });
    const published = grid.context();

    grid.update({ onRowClick: second });

    expect(grid.context()).toBe(published);
    expect(grid.context().props.onRowClick).toBe(second);
  });
});

describe('table options the grid asserts', () => {
  // `useTable` hands out the consumer's raw options, so what the grid asserts on
  // the table is observed through the updater it passes to `setOptions`.
  const asserted = (first: GridLayout, next: GridLayout, options: Options = {}) => {
    const grid = renderStableGrid(options, { tableLayout: first });
    const { table } = grid.context();
    const setOptions = vi.spyOn(table, 'setOptions').mockImplementation(() => {});
    grid.update({ tableLayout: next });
    const applied = setOptions.mock.calls.map(([update]) =>
      functionalUpdate(update, table.options),
    );
    grid.unmount();
    return applied;
  };

  it('holds an explicit resize mode against the table options', () => {
    const off = { columnsResizable: false };
    const on: GridLayout = { columnsResizable: true, columnsResizeMode: 'onChange' };

    expect(asserted(off, on, { columnResizeMode: 'onEnd' })).toEqual([
      expect.objectContaining({ columnResizeMode: 'onChange' }),
    ]);
    expect(asserted(off, on, { columnResizeMode: 'onChange' })).toEqual([]);
  });

  it('keeps a cell selection across data edits unless the consumer decided', () => {
    const off = { cellSelection: false };
    const on = { cellSelection: true };

    expect(asserted(off, on)).toEqual([
      expect.objectContaining({ autoResetCellSelection: false }),
    ]);
    expect(asserted(off, on, { autoResetCellSelection: false })).toEqual([]);
  });

  it('clears the selection when the page changes, only with selection on', () => {
    const select = (grid: ReturnType<typeof renderGrid>) =>
      act(() => grid.table().setFocusedCell('1', 'name'));
    const options = { initialState: { pagination: { pageIndex: 0, pageSize: 1 } } };
    const on = renderGrid({ options, tableLayout: { cellSelection: true } });
    select(on);
    act(() => on.table().nextPage());
    expect(on.table().state.cellSelection).toEqual([]);
    on.unmount();

    const off = renderGrid({ options });
    select(off);
    act(() => off.table().nextPage());
    expect(off.table().state.cellSelection).not.toEqual([]);
  });

  it('holds the published value still while a column resize is in flight', () => {
    const grid = renderGrid({ recordCount: 3 });
    const resizing = (column: string | false) =>
      act(() =>
        grid.table().setColumnResizing((old) => ({ ...old, isResizingColumn: column })),
      );
    resizing('name');
    const held = grid.context();

    grid.update({ recordCount: 7 });
    expect(grid.context()).toBe(held);
    expect(held.recordCount).toBe(3);

    resizing(false);
    expect(grid.context().recordCount).toBe(7);
  });
});

describe('state atom subscription', () => {
  it('reads nothing from a missing atom', () => {
    const { result } = renderHook(() => ({
      plain: useDataGridAtom<number>(undefined),
      selected: useDataGridAtom<number, string>(undefined, (value) => `got ${value}`),
    }));

    expect(result.current).toEqual({ plain: undefined, selected: 'got undefined' });
  });

  it('follows an atom until it unmounts', () => {
    let value = 1;
    let notify = () => {};
    const unsubscribe = vi.fn();
    const atom = {
      get: () => value,
      subscribe: (listener: () => void) => {
        notify = listener;
        return { unsubscribe };
      },
    };
    const { result, unmount } = renderHook(() => useDataGridAtom(atom));

    act(() => {
      value = 2;
      notify();
    });
    expect(result.current).toBe(2);

    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });
});

describe('lean feature bundles', () => {
  it('renders without the selection and resizing features', async () => {
    const { tableFeatures, columnVisibilityFeature, columnPinningFeature, useTable } =
      await import('@tanstack/react-table');
    const { columnSizingFeature, columnOrderingFeature, rowPaginationFeature } =
      await import('@tanstack/react-table');
    const { rowPinningFeature, rowSelectionFeature, rowExpandingFeature, rowSortingFeature } =
      await import('@tanstack/react-table');
    const features = tableFeatures({
      columnVisibilityFeature,
      columnOrderingFeature,
      columnPinningFeature,
      columnSizingFeature,
      rowPaginationFeature,
      rowPinningFeature,
      rowSelectionFeature,
      rowExpandingFeature,
      rowSortingFeature,
    });
    const Lean = ({ page }: { page: number }) => {
      const table = useTable({
        features,
        columns: [{ id: 'name', header: 'Name', accessorFn: () => 'lean' }],
        data: PEOPLE,
        state: { pagination: { pageIndex: page, pageSize: 10 } },
      });
      return (
        <DataGrid table={table} recordCount={3} tableLayout={{ cellSelection: true }}>
          <DataGridContainer>
            <DataGridTable />
          </DataGridContainer>
        </DataGrid>
      );
    };
    const { rerender } = render(<Lean page={0} />);

    rerender(<Lean page={1} />);

    expect(screen.getByRole('table')).not.toHaveAttribute('aria-multiselectable');
    expect(COLUMNS).toHaveLength(3);
  });
});
