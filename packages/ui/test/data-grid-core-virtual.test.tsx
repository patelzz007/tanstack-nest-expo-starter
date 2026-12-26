import { DataGridScrollArea } from '@repo/ui/components/data-grid/data-grid-scroll-area';
import {
  DataGridTableVirtual,
  type DataGridTableVirtualProps,
} from '@repo/ui/components/data-grid/data-grid-table-virtual';
import { act, fireEvent, screen } from '@testing-library/react';
import { z } from 'zod';

import {
  all,
  bodyRows,
  COLUMNS,
  headCell,
  manyPeople,
  one,
  renderGrid,
  type Columns,
  type GridProps,
  type Person,
} from './data-grid-core.fixtures';

const MANY = manyPeople(200);

/** Rows are 40 high and columns 100 wide in a 200 by 300 viewport. */
const stubViewport = () => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.tagName === 'TR' ? 40 : 200;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(200);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(8000);
  vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(3000);
};

const virtual = (
  props: DataGridTableVirtualProps<Person> = {},
  grid: GridProps = {},
): GridProps => ({
  data: MANY,
  options: { initialState: { pagination: { pageIndex: 0, pageSize: 500 } } },
  ...grid,
  children: <DataGridTableVirtual height={200} estimateSize={40} overscan={1} {...props} />,
});

const rowIds = () => bodyRows().map((row) => row.dataset.rowId);
const scroller = () => one('[data-slot="data-grid-table-viewport"]');
const scrollTo = (top: number) => {
  const element = scroller();
  element.scrollTop = top;
  fireEvent.scroll(element);
};
const spacers = () =>
  all('tbody tr[aria-hidden="true"] td[colspan]').map((cell) => cell.style.height);

beforeEach(() => stubViewport());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('row window', () => {
  it('mounts a window and pads the rest with spacers as it scrolls', () => {
    renderGrid(virtual());
    expect(rowIds().at(0)).toBe('0');
    expect(spacers()).toEqual([expect.stringMatching(/px$/)]);
    expect(scroller().style.overflow).toBe('auto');

    scrollTo(4000);

    expect(rowIds()).toContain('100');
    expect(rowIds()).not.toContain('0');
    expect(spacers()).toHaveLength(2);
  });

  it('renders every row when virtualization is off', () => {
    renderGrid(virtual({ virtualizerOptions: { enabled: false } }, { data: manyPeople(30) }));

    expect(bodyRows()).toHaveLength(30);
    expect(bodyRows().at(3)).toHaveAttribute('data-index', '3');
  });

  it('keeps pinned rows mounted around the window', () => {
    renderGrid(
      virtual(
        {},
        {
          tableLayout: { rowsPinnable: true },
          options: {
            initialState: {
              pagination: { pageIndex: 0, pageSize: 500 },
              rowPinning: { top: ['1', '2'], bottom: ['3', '4'] },
            },
          },
        },
      ),
    );

    expect(bodyRows().at(1)).toHaveAttribute('data-row-pinned-boundary', 'top');
    expect(bodyRows().at(0)).not.toHaveAttribute('data-row-pinned-boundary');
    expect(bodyRows().at(-2)).toHaveAttribute('data-row-pinned-boundary', 'bottom');
    expect(bodyRows().at(-1)).not.toHaveAttribute('data-row-pinned-boundary');
  });

  it.each([
    { top: ['0'], bottom: [], expected: [null] },
    { top: [], bottom: ['0'], expected: [null] },
    { top: ['0'], bottom: ['1'], expected: [null, 'bottom'] },
  ])('marks no boundary without a section on the other side (%o)', ({ top, bottom, expected }) => {
    renderGrid(
      virtual(
        {},
        {
          data: manyPeople(top.length + bottom.length),
          tableLayout: { rowsPinnable: true },
          options: { initialState: { rowPinning: { top, bottom } } },
        },
      ),
    );
    const boundaries = bodyRows().map((row) => row.getAttribute('data-row-pinned-boundary'));

    expect(boundaries).toEqual(expected);
  });

  it('uses the sizes, keys and measurements the consumer supplies', () => {
    const estimateSize = vi.fn(() => 40);
    const getItemKey = vi.fn((index: number) => `key-${index}`);
    const measureElement = vi.fn(() => 40);
    renderGrid(
      virtual({
        virtualizerOptions: { estimateSize, getItemKey, measureElement, overscan: 0 },
      }),
    );

    expect(estimateSize).toHaveBeenCalledWith(0, expect.objectContaining({ id: '0' }));
    expect(getItemKey).toHaveBeenCalledWith(0, expect.objectContaining({ id: '0' }));
    expect(measureElement).toHaveBeenCalled();
    expect(bodyRows()).toHaveLength(5);
  });

  it('answers for an index that no longer has a row', () => {
    let seen: { key: string | number | bigint; size: number } | undefined;
    renderGrid(
      virtual({
        virtualizerOptions: {
          onChange: (instance) => {
            seen = {
              key: instance.options.getItemKey(999),
              size: instance.options.estimateSize(999),
            };
          },
        },
      }),
    );

    scrollTo(400);

    expect(seen).toEqual({ key: 999, size: 40 });
  });

  it('can scroll an element of the consumer', () => {
    const outer = document.body.appendChild(document.createElement('div'));
    const getScrollElement = vi.fn(() => outer);
    renderGrid(virtual({ virtualizerOptions: { getScrollElement } }));

    expect(getScrollElement).toHaveBeenLastCalledWith(
      expect.objectContaining({ containerElement: scroller(), scrollElement: scroller() }),
    );
    outer.remove();
  });

  it('leaves scrolling to a surrounding scroll area', () => {
    renderGrid({
      ...virtual(),
      children: (
        <DataGridScrollArea>
          <DataGridTableVirtual />
        </DataGridScrollArea>
      ),
    });

    expect(scroller().style.overflow).toBe('');
    expect(scroller()).not.toHaveClass('block');
  });

  it('keeps the body still while a column resizes', () => {
    const grid = renderGrid(virtual({}, { tableLayout: { columnsResizable: true } }));
    const resizing = (column: string | false) =>
      act(() => grid.table().setColumnResizing((old) => ({ ...old, isResizingColumn: column })));
    resizing('name');
    const first = bodyRows();

    scrollTo(4000);
    expect(bodyRows()).toEqual(first);

    // The release commits the new width, which is what brings the body up to date.
    act(() => grid.table().setColumnSizing({ name: 160 }));
    resizing(false);
    expect(rowIds()).toContain('100');
  });
});

describe('body states', () => {
  it('shows a loading row, then the empty message', () => {
    const grid = renderGrid(virtual({}, { data: [], isLoading: true }));
    expect(screen.getByText('Loading...')).toBeInTheDocument();

    grid.update(virtual({}, { data: [] }));

    expect(screen.getByText('No data available')).toBeInTheDocument();
  });

  it('reports fetching and the end of the data', () => {
    const onFetchMore = vi.fn();
    const messages = { fetchingMoreMessage: 'More coming', allRowsLoadedMessage: 'That is all' };
    const data = manyPeople(3);
    const grid = renderGrid(virtual({ onFetchMore, isFetchingMore: true }, { ...messages, data }));
    expect(screen.getByText('More coming')).toBeInTheDocument();
    expect(onFetchMore).not.toHaveBeenCalled();

    grid.update(virtual({ onFetchMore, hasMore: false }, { ...messages, data }));

    expect(screen.getByText('That is all')).toBeInTheDocument();
    expect(onFetchMore).not.toHaveBeenCalled();
  });

  it('falls back to the loading message and built-in labels', () => {
    const data = manyPeople(3);
    const grid = renderGrid(
      virtual({ onFetchMore: () => {}, isFetchingMore: true }, { data, loadingMessage: 'Wait' }),
    );
    expect(screen.getByText('Wait')).toBeInTheDocument();

    grid.update(virtual({ onFetchMore: () => {}, hasMore: false }, { data }));

    expect(screen.getByText('All records loaded')).toBeInTheDocument();
  });

  it('asks for a page once per row count', () => {
    const onFetchMore = vi.fn();
    const data = manyPeople(3);
    const grid = renderGrid(virtual({ onFetchMore }, { data }));
    expect(onFetchMore).toHaveBeenCalledTimes(1);

    scrollTo(10);
    grid.update(virtual({ onFetchMore: () => onFetchMore() }, { data }));
    expect(onFetchMore).toHaveBeenCalledTimes(1);

    grid.update(virtual({ onFetchMore, fetchMoreOffset: -5 }, { data: manyPeople(4) }));
    expect(onFetchMore).toHaveBeenCalledTimes(2);
  });

  it('waits for the end to come into view', () => {
    const onFetchMore = vi.fn();
    renderGrid(virtual({ onFetchMore }));

    expect(onFetchMore).not.toHaveBeenCalled();
  });

  it('has nothing to fetch from when no row is in the window', () => {
    const onFetchMore = vi.fn();
    renderGrid(virtual({ onFetchMore }, { data: [] }));

    expect(onFetchMore).not.toHaveBeenCalled();
  });

  it('draws the header, footer, spacer and draft rows around the window', () => {
    renderGrid(
      virtual(
        {
          footerContent: (
            <tr>
              <td>foot</td>
            </tr>
          ),
        },
        {
          tableLayout: { rowBorder: false, columnsResizable: true },
          appendRow: (
            <tr>
              <td>draft</td>
            </tr>
          ),
          onRowCreate: () => {},
        },
      ),
    );

    expect(screen.getByText('foot')).toBeInTheDocument();
    expect(screen.getByText('draft')).toBeInTheDocument();
    expect(one('[data-slot="data-grid-table-body-spacer"]')).toBeInTheDocument();
    expect(
      headCell('name').querySelector('[data-slot="data-grid-table-resize-handle"]'),
    ).not.toBeNull();
  });

  it('can leave the header out', () => {
    renderGrid(virtual({ renderHeader: false }));

    expect(all('thead')).toHaveLength(0);
  });

  it('keeps pinned cells beside spacer rows', () => {
    renderGrid(
      virtual(
        {},
        {
          tableLayout: { columnsResizable: true, columnsPinnable: true, cellBorder: true },
          options: {
            initialState: {
              pagination: { pageIndex: 0, pageSize: 500 },
              columnPinning: { start: ['name'], end: ['age'] },
            },
          },
        },
      ),
    );

    const cells = all('tbody tr[aria-hidden="true"] td');
    expect(cells.at(0)).toHaveAttribute('data-last-col', 'start');
    expect(cells.at(0)).toHaveClass('border-e', 'data-pinned:isolate');
    expect(cells.at(-1)).toHaveAttribute('data-last-col', 'end');
    expect(cells).toHaveLength(4);
  });

  it('keeps spacer rows plain without pin, resize or border options', () => {
    renderGrid(
      virtual(
        {},
        {
          options: {
            initialState: {
              pagination: { pageIndex: 0, pageSize: 500 },
              columnPinning: { start: ['name'], end: [] },
            },
          },
        },
      ),
    );

    const cells = all('tbody tr[aria-hidden="true"] td');
    expect(cells.at(0)).not.toHaveClass('border-e');
    expect(cells.at(0)?.style.width).toBe('');
  });
});

const WIDE: Columns = Array.from({ length: 30 }, (_, index) => ({
  id: `c${index}`,
  header: `c${index}`,
  size: 100,
  accessorFn: () => index,
}));

const RequestSchema = z.object({
  behavior: z.string(),
  top: z.number().optional(),
  left: z.number().optional(),
});

/** The scrolls that ask for something; the virtualizer's own carry no behavior. */
const requests = (calls: readonly (readonly (object | number)[])[]) =>
  calls.flatMap((call) => {
    const request = RequestSchema.safeParse(call.at(0));
    return request.success ? [request.data] : [];
  });

const columnIds = () => all('thead th[data-col-id]').map((cell) => cell.dataset.colId);
const columnSpacers = () => all('thead [data-col-spacer]').map((cell) => cell.dataset.colSpacer);
const windowed = (props: DataGridTableVirtualProps<Person> = {}, grid: GridProps = {}): GridProps =>
  virtual(
    { columnVirtualizerOptions: { enabled: true, overscan: 0 }, ...props },
    { columns: WIDE, ...grid },
  );

const scrollAcross = (left: number) => {
  const element = scroller();
  element.scrollLeft = left;
  fireEvent.scroll(element);
};

describe('column window', () => {
  it('mounts the visible center columns and spans the rest', () => {
    renderGrid(windowed({}, { tableLayout: { columnsResizable: true } }));
    expect(columnIds()).toEqual(['c0', 'c1', 'c2']);
    expect(columnSpacers()).toEqual(['end']);
    expect(all('tbody tr[data-row-id="0"] td[data-column-index]')).toHaveLength(3);

    scrollAcross(1000);

    expect(columnIds()).toEqual(['c10', 'c11', 'c12']);
    expect(columnSpacers()).toEqual(['start', 'end']);
    expect(all('tbody tr[data-row-id="0"] [data-col-spacer]')).toHaveLength(2);

    scrollAcross(2700);
    expect(columnSpacers()).toEqual(['start']);
  });

  it('keeps pinned columns mounted outside the window', () => {
    renderGrid(
      windowed(
        { columnVirtualizerOptions: { enabled: true } },
        {
          options: {
            initialState: {
              pagination: { pageIndex: 0, pageSize: 500 },
              columnPinning: { start: ['c0'], end: ['c29'] },
            },
          },
        },
      ),
    );

    expect(columnIds()?.at(0)).toBe('c0');
    expect(columnIds()?.at(-1)).toBe('c29');
    expect(columnIds().length).toBeLessThan(12);
  });

  it.each<[string, GridProps]>([
    ['an auto layout', { tableLayout: { width: 'auto' } }],
    ['grouped columns', { columns: [{ id: 'g', header: 'g', columns: WIDE }] }],
    [
      'a spanning header',
      { columns: [{ id: 'a', header: 'a', meta: { headerColSpan: 2 } }, ...WIDE] },
    ],
  ])('renders every column under %s', (_label, grid) => {
    renderGrid(windowed({}, grid));

    expect(all('[data-col-spacer]')).toHaveLength(0);
  });

  it('reveals a column on request, once per request', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollTo');
    const grid = renderGrid(windowed({ scrollToColumnIndex: 20, scrollToColumnAlign: 'start' }));
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ left: 2000 }));
    const calls = scroll.mock.calls.length;

    grid.update(windowed({ scrollToColumnIndex: 20, scrollToColumnAlign: 'start' }));
    expect(scroll).toHaveBeenCalledTimes(calls);

    grid.update(
      windowed({
        scrollToColumnIndex: 25,
        scrollToColumnAlign: 'start',
        scrollBehavior: 'smooth',
      }),
    );
    expect(scroll).toHaveBeenLastCalledWith(
      expect.objectContaining({ left: 2500, behavior: 'smooth' }),
    );
  });

  it.each([-1, 30])('ignores the out of range column %i', (scrollToColumnIndex) => {
    const scroll = vi.spyOn(Element.prototype, 'scrollTo');

    renderGrid(windowed({ scrollToColumnIndex }));

    expect(requests(scroll.mock.calls)).toEqual([]);
  });

  it('reads a right-to-left container', () => {
    const style = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
      Object.defineProperty(style(element), 'direction', { value: 'rtl' }),
    );
    renderGrid(windowed());

    scrollAcross(-1000);

    expect(columnIds()).toContain('c10');
  });
});

/** Lays row `n` out at 40 * n minus the scroll offset, under a 40 high header. */
const stubRects = (headerTop = 0) =>
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.tagName === 'THEAD') return new DOMRect(0, headerTop, 300, 40);
    const index = this.getAttribute('data-index');
    if (index === null) return new DOMRect(0, 0, 300, 200);
    const element = this.closest<HTMLElement>('[data-slot="data-grid-table-viewport"]');
    return new DOMRect(0, Number(index) * 40 - (element?.scrollTop ?? 0), 300, 40);
  });

describe('revealing a row', () => {
  const tops = () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollTo');
    return {
      scroll,
      last: () => scroll.mock.lastCall,
    };
  };

  it.each([
    ['start', 3, 120],
    ['end', 6, 80],
    ['center', 5, 120],
    ['auto', 6, 80],
  ] satisfies ['start' | 'end' | 'center' | 'auto', number, number][])(
    'aligns a mounted row to %s',
    (scrollToRowAlign, scrollToRowIndex, top) => {
      stubRects();
      const { last } = tops();

      renderGrid(virtual({ scrollToRowIndex, scrollToRowAlign, overscan: 10 }));

      expect(last()).toEqual([{ behavior: 'auto', top }]);
    },
  );

  it('scrolls up to a row above the view and stays put for a visible one', () => {
    stubRects();
    const { last, scroll } = tops();
    const grid = renderGrid(virtual({ overscan: 10 }));
    scrollTo(100);
    scroll.mockClear();

    grid.update(virtual({ overscan: 10, scrollToRowIndex: 1 }));
    expect(last()).toEqual([{ behavior: 'auto', top: 40 }]);

    scroll.mockClear();
    scrollTo(0);
    grid.update(virtual({ overscan: 10, scrollToRowIndex: 2 }));
    // Visible already: the pending scroll is cancelled where the view is.
    expect(requests(scroll.mock.calls)).toEqual([{ behavior: 'auto', top: 0 }]);
  });

  it('does not move for a first request that is already in view', () => {
    stubRects();
    const { scroll } = tops();

    renderGrid(
      virtual(
        { virtualizerOptions: { enabled: false }, scrollToRowIndex: 1 },
        { data: manyPeople(20) },
      ),
    );

    expect(requests(scroll.mock.calls).map((request) => request.top)).not.toContain(40);
    expect(scroller().scrollTop).toBe(0);
  });

  it('repeats only when the request changes, and cancels when it is withdrawn', () => {
    stubRects();
    const { scroll, last } = tops();
    const grid = renderGrid(virtual({ overscan: 10, scrollToRowIndex: 8 }));
    const calls = scroll.mock.calls.length;

    grid.update(virtual({ overscan: 10, scrollToRowIndex: 8 }));
    expect(scroll).toHaveBeenCalledTimes(calls);

    grid.update(virtual({ overscan: 10 }));
    expect(last()).toEqual([{ behavior: 'auto', top: 0 }]);
    scroll.mockClear();
    grid.update(virtual({ overscan: 10, scrollToRowIndex: 999 }));
    expect(requests(scroll.mock.calls)).toEqual([]);
  });

  it('cancels without scrolling anywhere when the scroll element is gone', () => {
    stubRects();
    const { scroll } = tops();
    let element: HTMLElement | null = document.body.appendChild(document.createElement('div'));
    const options = { getScrollElement: () => element, enabled: false };
    const grid = renderGrid(
      virtual({ virtualizerOptions: options, scrollToRowIndex: 8 }, { data: manyPeople(20) }),
    );
    scroll.mockClear();
    element.remove();
    element = null;

    grid.update(virtual({ virtualizerOptions: options }, { data: manyPeople(20) }));
    grid.update(
      virtual({ virtualizerOptions: options, scrollToRowIndex: 4 }, { data: manyPeople(20) }),
    );

    expect(requests(scroll.mock.calls)).toEqual([]);
  });

  it('leaves room for a sticky header that covers the top', () => {
    stubRects();
    const { last } = tops();

    renderGrid(
      virtual(
        { scrollToRowIndex: 6, scrollToRowAlign: 'start', overscan: 10 },
        {
          tableLayout: { headerSticky: true },
        },
      ),
    );

    expect(last()).toEqual([{ behavior: 'auto', top: 200 }]);
  });

  it.each<[string, number, DataGridTableVirtualProps<Person>]>([
    ['is scrolled away', 80, {}],
    ['is missing', 0, { renderHeader: false }],
  ])('takes no offset for a header that %s', (_label, headerTop, props) => {
    stubRects(headerTop);
    const { last } = tops();
    const grid = renderGrid(
      virtual({ overscan: 10, ...props }, { tableLayout: { headerSticky: true } }),
    );
    if (props.renderHeader === false) one('table').querySelector('thead')?.remove();

    grid.update(
      virtual(
        { overscan: 10, scrollToRowIndex: 6, scrollToRowAlign: 'start', ...props },
        { tableLayout: { headerSticky: true } },
      ),
    );

    expect(last()).toEqual([{ behavior: 'auto', top: 240 }]);
  });

  it('looks for a sticky header that is not there', () => {
    stubRects();
    const { last } = tops();
    const grid = renderGrid(virtual({ overscan: 10 }, { tableLayout: { headerSticky: true } }));
    one('table thead').remove();

    grid.update(
      virtual(
        { overscan: 10, scrollToRowIndex: 6, scrollToRowAlign: 'start' },
        { tableLayout: { headerSticky: true } },
      ),
    );

    expect(last()).toEqual([{ behavior: 'auto', top: 240 }]);
  });

  it('asks the virtualizer first for a row that is not mounted, then aligns it', () => {
    stubRects();
    const { scroll } = tops();
    const grid = renderGrid(virtual({ scrollToRowIndex: 100, scrollToRowAlign: 'start' }));
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ top: 4000 }));

    scrollTo(4000);

    expect(rowIds()).toContain('100');
    scroll.mockClear();
    grid.update(virtual({ scrollToRowIndex: 100, scrollToRowAlign: 'start' }));
    expect(requests(scroll.mock.calls)).toEqual([]);
  });

  it('keeps waiting while the row is listed but not in the document', () => {
    stubRects();
    const { scroll } = tops();
    renderGrid(virtual({ scrollToRowIndex: 100 }, { tableLayout: { columnsResizable: true } }));
    scroll.mockClear();
    vi.spyOn(Element.prototype, 'querySelector').mockReturnValue(null);

    scrollTo(4000);

    expect(requests(scroll.mock.calls)).toEqual([]);
  });

  it('does not chase an unmounted row when virtualization is off', () => {
    const { scroll } = tops();
    vi.spyOn(Element.prototype, 'querySelector').mockReturnValue(null);
    renderGrid(
      virtual(
        { virtualizerOptions: { enabled: false }, scrollToRowIndex: 1 },
        { data: manyPeople(3) },
      ),
    );

    expect(requests(scroll.mock.calls)).toEqual([]);
  });

  it('sets the offset directly where elements cannot scrollTo', () => {
    stubRects();
    const original = Element.prototype.scrollTo;
    Reflect.deleteProperty(Element.prototype, 'scrollTo');

    renderGrid(
      virtual(
        { virtualizerOptions: { enabled: false }, scrollToRowIndex: 8 },
        { data: manyPeople(20) },
      ),
    );

    expect(scroller().scrollTop).toBe(160);
    Element.prototype.scrollTo = original;
  });

  it('uses the row height when its box reports none', () => {
    stubRects();
    const { last } = tops();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const index = this.getAttribute('data-index');
      return index === null
        ? new DOMRect(0, 0, 300, 200)
        : new DOMRect(0, Number(index) * 40, 300, 0);
    });

    renderGrid(virtual({ scrollToRowIndex: 8, scrollToRowAlign: 'center', overscan: 10 }));

    expect(last()).toEqual([{ behavior: 'auto', top: 240 }]);
  });

  it('keeps the filler column when there is no row to scroll to', () => {
    renderGrid(virtual({ scrollToRowIndex: 0 }, { data: [], columns: COLUMNS }));

    expect(screen.getByText('No data available')).toBeInTheDocument();
  });
});

describe('repeated and withdrawn requests', () => {
  it('does not scroll a column again when only the column objects are rebuilt', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollTo');
    const grid = renderGrid(windowed({ scrollToColumnIndex: 20 }));
    const before = requests(scroll.mock.calls).length;

    grid.update(windowed({ scrollToColumnIndex: 20 }, { columns: [...WIDE] }));

    expect(requests(scroll.mock.calls)).toHaveLength(before);
  });

  it('keeps the view when a request is withdrawn without virtualization', () => {
    stubRects();
    const scroll = vi.spyOn(Element.prototype, 'scrollTo');
    const props = { virtualizerOptions: { enabled: false } };
    const grid = renderGrid(virtual({ ...props, scrollToRowIndex: 8 }, { data: manyPeople(20) }));
    scroll.mockClear();

    grid.update(virtual(props, { data: manyPeople(20) }));

    expect(requests(scroll.mock.calls)).toEqual([{ behavior: 'auto', top: 0 }]);
  });

  it('drops a pending row when the scroll element disappears', () => {
    stubRects();
    const element = document.body.appendChild(document.createElement('div'));
    let attached = true;
    const getScrollElement = () => (attached ? element : null);
    const scroll = vi.spyOn(Element.prototype, 'scrollTo');
    renderGrid(virtual({ virtualizerOptions: { getScrollElement }, scrollToRowIndex: 100 }));
    scroll.mockClear();

    attached = false;
    element.scrollTop = 4000;
    fireEvent.scroll(element);

    expect(requests(scroll.mock.calls)).toEqual([]);
    element.remove();
  });

  it('marks only the outermost of two pinned columns in a spacer row', () => {
    renderGrid(
      virtual(
        {},
        {
          tableLayout: { columnsPinnable: true },
          options: {
            initialState: {
              pagination: { pageIndex: 0, pageSize: 500 },
              columnPinning: { start: ['name', 'team'], end: ['age', 'extra'] },
            },
          },
          columns: [...COLUMNS, { id: 'extra', header: 'extra' }],
        },
      ),
    );

    expect(
      all('tbody tr[aria-hidden="true"] td').map((cell) => cell.getAttribute('data-last-col')),
    ).toEqual([null, 'start', null, 'end', null]);
  });
});
