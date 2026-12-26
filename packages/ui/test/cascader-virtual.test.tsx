import { Cascader, CascaderList, CascaderPanel } from '@repo/ui/components/cascader/cascader';
import {
  CascaderColumnPanel,
  CascaderColumns,
} from '@repo/ui/components/cascader/cascader-columns';
import { CascaderInput } from '@repo/ui/components/cascader/cascader-nav';
import type { CascaderNode } from '@repo/ui/components/cascader/cascader-types';
import {
  CascaderVirtualColumn,
  CascaderVirtualItems,
  useCascaderVirtualizer,
} from '@repo/ui/components/cascader/cascader-virtual';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';

// jsdom lays nothing out, so every element would be 0px tall and the window empty.
beforeAll(() => {
  // The virtualizer reads the viewport from client*, a measured row from offset*.
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(160);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(32);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
});
afterAll(() => vi.restoreAllMocks());

const many = (prefix: string, count: number): CascaderNode[] =>
  Array.from({ length: count }, (_, i) => ({ value: `${prefix}${i}`, label: `${prefix} ${i}` }));

const flat = many('row', 500);
const nested: CascaderNode[] = [
  { value: 'big', label: 'Big', children: many('kid', 300) },
  ...many('top', 300),
];

const options = () => screen.queryAllByRole('option');
const spacer = () => document.querySelector<HTMLElement>('[data-slot="cascader-virtual-spacer"]');

type RootProps = ComponentProps<typeof Cascader<object>>;

const List = (props: RootProps) => (
  <Cascader inline {...props}>
    <CascaderPanel>
      <CascaderInput />
      <CascaderList>
        <CascaderVirtualItems />
      </CascaderList>
    </CascaderPanel>
  </Cascader>
);

describe('CascaderVirtualItems', () => {
  it('renders everything below the threshold', () => {
    render(<List items={many('row', 5)} />);
    expect(options()).toHaveLength(5);
    expect(spacer()).toBeNull();
  });

  it('windows a long level, sizing the spacer and the set metadata', () => {
    render(<List items={flat} />);
    expect(options().length).toBeLessThan(40);
    expect(spacer()?.style.height).toBe(`${500 * 32}px`);
    expect(options().at(0)).toHaveAttribute('aria-setsize', '500');
    expect(options().at(1)).toHaveAttribute('aria-posinset', '2');
    expect(screen.getByRole('listbox')).toHaveAttribute('data-virtualized');
  });

  it('keeps the highlighted row mounted as the arrows walk past the window', async () => {
    render(<List items={flat} overscan={0} estimateRowSize={160} />);
    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('option', { name: /row 499/ })).toBeInTheDocument();
  });

  it('windows a tree with depth and expansion, and survives narrowing the query', async () => {
    render(<List items={nested} mode="tree" virtualize defaultExpanded={['big']} />);
    const rows = screen.getAllByRole('treeitem');
    expect(rows.at(0)).toHaveAttribute('aria-expanded', 'true');
    expect(rows.at(1)).toHaveAttribute('aria-level', '2');
    await userEvent.type(screen.getByRole('combobox'), 'kid 29');
    expect(screen.getAllByRole('treeitem').length).toBeLessThan(20);
  });

  it('shows the path under windowed deep hits and the paging row', async () => {
    const { unmount } = render(<List items={nested} searchScope="deep" virtualize />);
    await userEvent.type(screen.getByRole('combobox'), 'kid 1');
    expect(document.querySelector('[data-slot="cascader-item-path"]')).toHaveTextContent('Big');
    unmount();
    const getChildren = vi.fn(async () => ({ items: many('row', 3), nextCursor: 'n' }));
    render(<List items={[]} getChildren={getChildren} virtualize />);
    expect(await screen.findByRole('option', { name: /load more/i })).toHaveAttribute(
      'data-index',
      '3',
    );
  });

  it('honours per-list size and overscan', () => {
    render(
      <Cascader inline items={flat}>
        <CascaderList>
          <CascaderVirtualItems estimateSize={50} overscan={1} />
        </CascaderList>
      </Cascader>,
    );
    expect(options().length).toBeGreaterThan(0);
  });

  it('works in a hand-written scroll container', () => {
    render(
      <Cascader inline items={flat}>
        <div>
          <CascaderVirtualItems />
        </div>
      </Cascader>,
    );
    expect(spacer()).not.toBeNull();
  });

  it('measures the padding of the rows box', () => {
    const real = window.getComputedStyle.bind(window);
    const padded = document.createElement('div');
    padded.style.paddingTop = '4px';
    padded.style.paddingLeft = '6px';
    const styles = vi
      .spyOn(window, 'getComputedStyle')
      .mockImplementation((element) =>
        element.matches('[role="listbox"]') ? padded.style : real(element),
      );
    render(<List items={flat} />);
    expect(options().at(0)?.style.transform).toBe('translateY(4px)');
    expect(options().at(0)?.style.insetInlineStart).toBe('6px');
    styles.mockRestore();
  });
});

describe('useCascaderVirtualizer', () => {
  it('uses its defaults and ignores a highlight beyond the count', () => {
    const element = document.createElement('div');
    const { result } = renderHook(() =>
      useCascaderVirtualizer({
        count: 10,
        getScrollElement: () => element,
        getItemKey: (i) => i,
        activeIndex: 50,
      }),
    );
    expect(result.current.getTotalSize()).toBe(320);
    const bare = renderHook(() =>
      useCascaderVirtualizer({ count: 0, getScrollElement: () => null, getItemKey: (i) => i }),
    );
    expect(bare.result.current.getVirtualItems()).toEqual([]);
  });
});

const Columns = ({
  column,
  ...props
}: RootProps & { column?: ComponentProps<typeof CascaderVirtualColumn> }) => (
  <Cascader inline mode="columns" {...props}>
    <CascaderPanel>
      <CascaderInput />
      <CascaderColumns>
        {(entry) => <CascaderVirtualColumn {...column} column={entry} />}
      </CascaderColumns>
    </CascaderPanel>
  </Cascader>
);

const columnAt = (depth: number) => {
  const found = document.querySelector<HTMLElement>(
    `[data-slot="cascader-column"][data-depth="${depth}"]`,
  );
  if (!found) throw new Error(`no column ${depth}`);
  return found;
};

describe('CascaderVirtualColumn', () => {
  it('leaves short columns alone', () => {
    render(<Columns items={many('row', 3)} />);
    expect(columnAt(0)).not.toHaveAttribute('data-virtualized');
    expect(options()).toHaveLength(3);
  });

  it('windows the active listbox and the button trail independently', () => {
    render(<Columns items={nested} defaultPath={['big']} />);
    expect(columnAt(0)).toHaveAttribute('data-virtualized');
    expect(columnAt(1)).toHaveAttribute('data-virtualized');
    const open = screen.getByRole('button', { name: /big/i });
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(open.getAttribute('aria-controls')).toBe(columnAt(1).id);
    expect(open).not.toHaveAttribute('aria-setsize');
    expect(options().at(0)).toHaveAttribute('aria-setsize', '300');
    expect(options().length).toBeLessThan(40);
  });

  it('follows the highlight and takes its own sizes', async () => {
    render(<Columns items={flat} />);
    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('option', { name: /row 499/ })).toBeInTheDocument();
  });

  it('can be forced on or off', () => {
    const { unmount } = render(<Columns items={many('row', 3)} virtualize column={undefined} />);
    expect(columnAt(0)).toHaveAttribute('data-virtualized');
    unmount();
    render(<Columns items={nested} defaultPath={['big']} virtualize={false} />);
    expect(columnAt(0)).not.toHaveAttribute('data-virtualized');
  });
});

describe('CascaderColumns', () => {
  const tree: CascaderNode[] = [{ value: 'a', label: 'A', children: [{ value: 'b', label: 'B' }] }];

  it('renders nothing, and says why, outside columns mode', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <Cascader inline items={tree}>
        <CascaderColumns />
      </Cascader>,
    );
    expect(document.querySelector('[data-slot="cascader-columns"]')).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('renders nothing in `mode="drill"`'));
    vi.stubEnv('NODE_ENV', 'production');
    render(
      <Cascader inline items={tree} mode="tree">
        <CascaderColumns />
      </Cascader>,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
    warn.mockRestore();
  });

  it('publishes its width and height cap as CSS lengths', () => {
    const shell = () => document.querySelector<HTMLElement>('[data-slot="cascader-columns"]');
    const { unmount } = render(
      <Cascader inline mode="columns" items={tree}>
        <CascaderColumns />
      </Cascader>,
    );
    expect(shell()?.style.getPropertyValue('--cascader-column-width')).toBe('220px');
    expect(shell()?.style.getPropertyValue('--cascader-max-height')).toBe('');
    unmount();
    render(
      <Cascader inline mode="columns" items={tree} maxHeight={100}>
        <CascaderColumns columnWidth="12rem" />
      </Cascader>,
    );
    expect(shell()?.style.getPropertyValue('--cascader-column-width')).toBe('12rem');
    expect(shell()?.style.getPropertyValue('--cascader-max-height')).toBe('100px');
  });

  it('shows loading, error with retry, and empty per column', async () => {
    let fail: (error: Error) => void = () => {};
    const getChildren = vi.fn(
      () =>
        new Promise<CascaderNode[]>((_resolve, reject) => {
          fail = reject;
        }),
    );
    render(
      <Cascader inline mode="columns" items={[]} getChildren={getChildren}>
        <CascaderPanel>
          <CascaderColumns />
        </CascaderPanel>
      </Cascader>,
    );
    const state = () => document.querySelector('[data-slot="cascader-column-empty"]');
    expect(state()).toHaveAttribute('data-state', 'loading');
    await act(async () => {});
    await act(async () => fail(new Error('x')));
    expect(state()).toHaveAttribute('data-state', 'error');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(state()).toHaveAttribute('data-state', 'loading');
  });

  it('says an empty level is empty and names a global search for the root', async () => {
    const { unmount } = render(
      <Cascader inline mode="columns" items={[]}>
        <CascaderColumns />
      </Cascader>,
    );
    expect(document.querySelector('[data-slot="cascader-column-empty"]')).toHaveTextContent(
      'No results found.',
    );
    unmount();
    render(
      <Cascader inline mode="columns" items={tree} searchScope="global" defaultPath={['a']}>
        <CascaderPanel>
          <CascaderInput />
          <CascaderColumns />
        </CascaderPanel>
      </Cascader>,
    );
    expect(columnAt(1)).toHaveAttribute('aria-label', 'A');
    await userEvent.type(screen.getByRole('combobox'), 'b');
    const active = document.querySelector('[data-slot="cascader-column"][data-active]');
    expect(active).toHaveAttribute('aria-label', 'Top level');
  });

  it('lets a caller replace a panel body', () => {
    render(
      <Cascader inline mode="columns" items={tree}>
        <CascaderColumns>
          {(column) => (
            <CascaderColumnPanel column={column}>
              <p>custom rows</p>
            </CascaderColumnPanel>
          )}
        </CascaderColumns>
      </Cascader>,
    );
    expect(screen.getByText('custom rows')).toBeInTheDocument();
  });
});
