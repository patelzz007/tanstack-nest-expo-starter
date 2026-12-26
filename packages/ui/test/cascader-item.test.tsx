import {
  Cascader,
  CascaderEmpty,
  CascaderList,
  CascaderPanel,
  type CascaderSingleProps,
  type CascaderMultipleProps,
} from '@repo/ui/components/cascader/cascader';
import { CascaderColumns } from '@repo/ui/components/cascader/cascader-columns';
import {
  CascaderGroup,
  CascaderItem,
  CascaderItems,
  CascaderLabel,
  CascaderSeparator,
  getCascaderMoreProps,
} from '@repo/ui/components/cascader/cascader-item';
import { createCascaderMoreNode } from '@repo/ui/components/cascader/cascader-lib';
import { CascaderInput } from '@repo/ui/components/cascader/cascader-nav';
import type { CascaderNode, CascaderMode } from '@repo/ui/components/cascader/cascader-types';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

const items: CascaderNode[] = [
  { value: 'plain', label: 'Plain', icon: <b>icon</b>, description: 'Described' },
  {
    value: 'team',
    label: 'Team',
    children: [
      { value: 'ada', label: 'Ada' },
      { value: 'bob', label: 'Bob' },
    ],
  },
  { value: 'shut', label: 'Shut', disabled: true, children: [{ value: 'in', label: 'Inside' }] },
];

type Props = Omit<CascaderSingleProps, 'items'> & { items?: CascaderNode[]; rows?: ReactNode };
type MultiProps = Omit<CascaderMultipleProps, 'items'> & {
  items?: CascaderNode[];
  rows?: ReactNode;
};

const body = (mode: string | undefined, rows: ReactNode) => (
  <CascaderPanel>
    <CascaderInput />
    <CascaderEmpty />
    {mode === 'columns' ? (
      <CascaderColumns />
    ) : (
      <CascaderList>{rows ?? <CascaderItems />}</CascaderList>
    )}
  </CascaderPanel>
);

const Single = ({ items: own = items, rows, ...props }: Props) => (
  <Cascader inline items={own} {...props}>
    {body(props.mode, rows)}
  </Cascader>
);
const Multi = ({ items: own = items, rows, ...props }: Omit<MultiProps, 'multiple'>) => (
  <Cascader inline multiple items={own} {...props}>
    {body(props.mode, rows)}
  </Cascader>
);

const row = (name: RegExp, role = 'option') => screen.getByRole(role, { name });
const part = (element: Element, slot: string): Element => {
  const found = element.querySelector(`[data-slot="${slot}"]`);
  if (!found) throw new Error(`no ${slot}`);
  return found;
};
const trail = (name: RegExp) => screen.getByRole('button', { name });

afterEach(() => vi.useRealTimers());

describe('CascaderItem rows', () => {
  it('draws icon, description, count and branch wording', () => {
    render(<Single />);
    expect(row(/plain/i)).toHaveTextContent('iconPlainDescribed');
    expect(row(/team/i)).toHaveAttribute('aria-haspopup', 'listbox');
    expect(row(/team/i)).toHaveTextContent('2 items, submenu');
    expect(row(/shut/i)).toHaveAttribute('aria-disabled', 'true');
  });

  it('opens a branch from its chevron when the row itself commits', async () => {
    const onValueChange = vi.fn();
    render(<Single selectable="any" onValueChange={onValueChange} />);
    await userEvent.click(part(row(/shut/i), 'cascader-item-chevron'));
    expect(screen.queryByRole('option', { name: /inside/i })).not.toBeInTheDocument();
    await userEvent.click(part(row(/team/i), 'cascader-item-chevron'));
    expect(row(/ada/i)).toBeInTheDocument();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('ignores presses on a disabled row, even dispatched directly', () => {
    const onPathChange = vi.fn();
    const onValueChange = vi.fn();
    const node: CascaderNode = { value: 'shut', label: 'Shut', disabled: true };
    render(
      <Single
        selectable="any"
        onPathChange={onPathChange}
        onValueChange={onValueChange}
        rows={<CascaderItem node={node} />}
      />,
    );
    fireEvent.click(row(/shut/i));
    fireEvent.mouseUp(row(/shut/i));
    expect(onPathChange).not.toHaveBeenCalled();
    expect(onValueChange).not.toHaveBeenCalled();
    expect(row(/shut/i)).toHaveAttribute('aria-disabled', 'true');
  });

  it('passes row presses through to the caller and keeps a branch from selecting', () => {
    const onValueChange = vi.fn();
    const onMouseUp = vi.fn();
    const team: CascaderNode = { value: 'team', label: 'Team' };
    render(
      <Single
        onValueChange={onValueChange}
        rows={<CascaderItem node={team} branch onMouseUp={onMouseUp} />}
      />,
    );
    fireEvent.mouseUp(row(/team/i));
    expect(onMouseUp).toHaveBeenCalled();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('counts selected descendants on a branch in multi-select', () => {
    render(<Multi defaultValue={['ada']} />);
    expect(part(row(/team/i), 'cascader-item-count')).toHaveTextContent('1');
    expect(part(row(/team/i), 'cascader-item-count')).toHaveAttribute('data-selected-count');
    expect(row(/team/i)).toHaveTextContent('1 selected');
  });

  it('marks a partially selected branch as mixed', () => {
    render(<Multi cascade selectable="any" defaultValue={['ada']} />);
    expect(row(/team/i)).toHaveAttribute('aria-checked', 'mixed');
    expect(row(/team/i).querySelector('[data-slot="cascader-item-dash"]')).not.toBeNull();
  });

  it('drops the check and its gutter with indicator={false}', () => {
    render(<Single indicator={false} />);
    expect(row(/plain/i).querySelector('[data-slot="cascader-item-indicator"]')).toBeNull();
  });

  it('renders custom rows and labels', () => {
    const { unmount } = render(<Single renderItem={(node) => <em>custom {node.label}</em>} />);
    expect(row(/custom plain/i)).toBeInTheDocument();
    unmount();
    render(<Single renderLabel={(node, state) => <em>{`${node.label}:${state.count}`}</em>} />);
    expect(row(/team:2/i)).toBeInTheDocument();
  });

  it('accepts children from the list, in level and tree mode', () => {
    const { unmount } = render(
      <Single rows={<CascaderItems>{(node, i) => <p>{`${i}-${node.value}`}</p>}</CascaderItems>} />,
    );
    expect(screen.getByText('1-team')).toBeInTheDocument();
    unmount();
    render(
      <Single
        mode="tree"
        rows={<CascaderItems>{(node) => <p>{`tree-${node.value}`}</p>}</CascaderItems>}
      />,
    );
    expect(screen.getByText('tree-team')).toBeInTheDocument();
  });

  it('shows the ancestor chain under deep search hits', async () => {
    const deep: CascaderNode[] = [
      {
        value: 'a',
        label: 'A',
        children: [{ value: 'b', label: 'B', children: [{ value: 'c', label: 'Cee' }] }],
      },
      { value: 'top', label: 'Topcee' },
    ];
    render(<Single items={deep} searchScope="deep" />);
    await userEvent.type(screen.getByRole('combobox'), 'cee');
    expect(part(row(/^cee/i), 'cascader-item-path')).toHaveTextContent('A/B');
    expect(row(/topcee/i).querySelector('[data-slot="cascader-item-path"]')).toBeNull();
  });
});

describe('CascaderItem in a tree', () => {
  const expander = (name: RegExp) => part(row(name, 'treeitem'), 'cascader-item-expander');

  it('expands and collapses from the expander without selecting', async () => {
    const onValueChange = vi.fn();
    render(<Single mode="tree" selectable="any" onValueChange={onValueChange} />);
    await userEvent.click(expander(/team/i));
    expect(row(/team/i, 'treeitem')).toHaveAttribute('aria-expanded', 'true');
    expect(row(/ada/i, 'treeitem')).toHaveAttribute('aria-level', '2');
    await userEvent.click(expander(/team/i));
    expect(screen.queryByRole('treeitem', { name: /ada/i })).not.toBeInTheDocument();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('lets a disabled branch close what expanded opened, never open it', async () => {
    const onExpandedChange = vi.fn();
    render(<Single mode="tree" defaultExpanded={['shut']} onExpandedChange={onExpandedChange} />);
    fireEvent.click(expander(/shut/i));
    expect(onExpandedChange).toHaveBeenLastCalledWith([]);
    onExpandedChange.mockClear();
    fireEvent.click(expander(/shut/i));
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it('does not add a query-held disabled row to expanded', async () => {
    const onExpandedChange = vi.fn();
    render(<Single mode="tree" onExpandedChange={onExpandedChange} />);
    await userEvent.type(screen.getByRole('combobox'), 'inside');
    fireEvent.click(expander(/shut/i));
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it('puts the checkbox at the head of the row in multi-select', () => {
    render(<Multi mode="tree" defaultValue={['ada']} defaultExpanded={['team']} />);
    expect(
      row(/team/i, 'treeitem').querySelector('[data-slot="cascader-item-checkbox-spacer"]'),
    ).not.toBeNull();
    expect(
      row(/bob/i, 'treeitem').querySelector('[data-slot="cascader-item-checkbox"]'),
    ).not.toBeNull();
    expect(
      row(/plain/i, 'treeitem').querySelector('[data-slot="cascader-item-expander-spacer"]'),
    ).not.toBeNull();
    expect(part(row(/team/i, 'treeitem'), 'cascader-item-count')).toHaveAttribute(
      'data-selected-count',
    );
  });

  it('shows the plain child count on a tree branch', () => {
    render(<Single mode="tree" />);
    expect(part(row(/team/i, 'treeitem'), 'cascader-item-count')).toHaveTextContent('2');
    expect(part(row(/team/i, 'treeitem'), 'cascader-item-count')).not.toHaveAttribute(
      'data-selected-count',
    );
  });
});

describe('CascaderItem in the columns trail', () => {
  const nested: CascaderNode[] = [
    {
      value: 'l1',
      label: 'One',
      children: [
        { value: 'l2', label: 'Two', children: [{ value: 'l3', label: 'Three' }] },
        { value: 'l2b', label: 'Other', children: [{ value: 'l3b', label: 'Deeper' }] },
      ],
    },
    { value: 'leaf', label: 'Leafy' },
    { value: 'no', label: 'Nope', disabled: true },
  ];

  it('commits a leaf and replaces the trail from its own depth', async () => {
    const onPathChange = vi.fn();
    const onValueChange = vi.fn();
    render(
      <Single
        mode="columns"
        items={nested}
        defaultPath={['l1', 'l2']}
        onPathChange={onPathChange}
        onValueChange={onValueChange}
      />,
    );
    fireEvent.click(trail(/nope/i));
    expect(onValueChange).not.toHaveBeenCalled();

    fireEvent.mouseDown(trail(/other/i));
    await userEvent.click(trail(/other/i));
    expect(onPathChange).toHaveBeenLastCalledWith(['l1', 'l2b'], { reason: 'drill' });

    await userEvent.click(trail(/leafy/i));
    expect(onValueChange).toHaveBeenCalledWith('leaf', expect.anything());
    expect(trail(/leafy/i)).toHaveTextContent('selected');
    expect(trail(/leafy/i).querySelector('[data-slot="cascader-item-indicator"]')).not.toBeNull();
  });

  it('navigates from a trail chevron when branches are selectable', async () => {
    const onPathChange = vi.fn();
    render(
      <Single
        mode="columns"
        selectable="any"
        items={nested}
        defaultPath={['l1', 'l2']}
        onPathChange={onPathChange}
      />,
    );
    const chevron = part(trail(/other/i), 'cascader-item-chevron');
    fireEvent.mouseDown(chevron);
    await userEvent.click(chevron);
    expect(onPathChange).toHaveBeenLastCalledWith(['l1', 'l2b'], { reason: 'drill' });
  });

  it('leaves an unselectable trail row alone and words a partial one', () => {
    const onValueChange = vi.fn();
    render(
      <Multi
        mode="columns"
        cascade
        selectable="any"
        items={nested}
        defaultPath={['l1']}
        defaultValue={['l3']}
        onValueChange={onValueChange}
      />,
    );
    expect(trail(/one/i)).toHaveTextContent('partially selected');
  });

  it('keeps a trail leaf that may not be committed inert', () => {
    const onValueChange = vi.fn();
    render(
      <Single
        mode="columns"
        items={nested}
        defaultPath={['l1']}
        selectable={() => false}
        onValueChange={onValueChange}
      />,
    );
    fireEvent.click(trail(/leafy/i));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('drills in after the pointer rests on a branch, with expandTrigger="hover"', () => {
    vi.useFakeTimers();
    const onPathChange = vi.fn();
    const { unmount } = render(
      <Single mode="columns" expandTrigger="hover" items={nested} onPathChange={onPathChange} />,
    );
    fireEvent.pointerEnter(row(/one/i));
    fireEvent.pointerEnter(row(/one/i));
    fireEvent.pointerLeave(row(/one/i));
    act(() => void vi.advanceTimersByTime(500));
    expect(onPathChange).not.toHaveBeenCalled();
    fireEvent.pointerEnter(row(/one/i));
    act(() => void vi.advanceTimersByTime(500));
    expect(onPathChange).toHaveBeenLastCalledWith(['l1'], { reason: 'drill' });
    fireEvent.pointerEnter(row(/two/i));
    unmount();
    act(() => void vi.advanceTimersByTime(500));
    expect(onPathChange).toHaveBeenCalledTimes(1);
  });
});

describe('paging row', () => {
  const root: CascaderNode[] = [{ value: 'repo', label: 'Repo', hasChildren: true }];
  const pages = () =>
    vi
      .fn()
      .mockResolvedValueOnce({ items: [{ value: 'a', label: 'Alpha' }], nextCursor: '1' })
      .mockRejectedValueOnce(new Error('page'))
      .mockResolvedValueOnce({ items: [{ value: 'b', label: 'Beta' }] });

  it('loads more, shows the failure, and retries', async () => {
    const getChildren = pages();
    render(<Single items={root} getChildren={getChildren} />);
    await userEvent.click(row(/repo/i));
    const more = await screen.findByRole('option', { name: /load more/i });
    expect(more).toHaveAttribute('data-state', 'idle');
    await userEvent.click(more);
    const failed = await screen.findByRole('option', { name: /could not load/i });
    expect(failed).toHaveTextContent('Retry');
    await userEvent.click(failed);
    expect(await screen.findByRole('option', { name: /beta/i })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /load more/i })).not.toBeInTheDocument();
  });

  it('spins while a page is in flight and ignores further presses', async () => {
    const getChildren = vi
      .fn()
      .mockResolvedValueOnce({ items: [{ value: 'a', label: 'Alpha' }], nextCursor: '1' })
      .mockReturnValue(new Promise(() => {}));
    render(<Single items={root} getChildren={getChildren} />);
    await userEvent.click(row(/repo/i));
    await userEvent.click(await screen.findByRole('option', { name: /load more/i }));
    const busy = await screen.findByRole('option', { name: /loading more/i });
    await userEvent.click(busy);
    expect(getChildren).toHaveBeenCalledTimes(2);
  });

  it('is a tree item in a tree, and a plain button in a columns trail', async () => {
    const onClick = vi.fn();
    const first = createCascaderMoreNode('p');
    const { unmount } = render(
      <Single
        mode="tree"
        rows={
          <>
            <CascaderItem node={first} depth={1} loading />
            <CascaderItem node={createCascaderMoreNode('q')} onClick={onClick}>
              own text
            </CascaderItem>
          </>
        }
      />,
    );
    expect(row(/^loading/i, 'treeitem')).toHaveAttribute('aria-level', '2');
    await userEvent.click(row(/own text/i, 'treeitem'));
    expect(onClick).toHaveBeenCalled();
    unmount();

    render(
      <Single
        rows={<CascaderItem as="button" node={createCascaderMoreNode('p', 2)} aria-setsize={3} />}
      />,
    );
    const button = trail(/load more/i);
    expect(button).not.toHaveAttribute('aria-setsize');
    expect(button).toHaveAttribute('tabindex', '-1');
  });

  it('ignores a press on a hand-built row with no level', () => {
    render(<Single rows={<CascaderItem node={{ value: 'x', label: 'X' }} as="button" />} />);
    expect(trail(/x/i)).toBeInTheDocument();
  });

  it('derives load props for paging and branch rows', () => {
    const states = new Map([['p', { loading: true, error: true, hasMore: false }]]);
    const on = { loading: false, error: false, childrenLoading: true, childrenError: true };
    expect(getCascaderMoreProps({ value: 'p', label: 'P' }, states)).toEqual(on);
    expect(getCascaderMoreProps(createCascaderMoreNode('p'), states)).toEqual({
      loading: true,
      error: true,
      childrenLoading: false,
      childrenError: false,
    });
    expect(getCascaderMoreProps(createCascaderMoreNode('z'), states)).toMatchObject({
      loading: false,
      error: false,
    });
  });
});

describe('branch loading affordances', () => {
  const lazy: CascaderNode[] = [{ value: 'repo', label: 'Repo', hasChildren: true }];

  it.each<CascaderMode>(['drill', 'tree'])(
    'shows the spinner then the retry in %s mode',
    async (mode) => {
      let reject: (error: Error) => void = () => {};
      const getChildren = vi.fn(
        () =>
          new Promise<CascaderNode[]>((_resolve, fail) => {
            reject = fail;
          }),
      );
      render(<Single mode={mode} items={lazy} getChildren={getChildren} />);
      const role = mode === 'tree' ? 'treeitem' : 'option';
      const slot = mode === 'tree' ? 'cascader-item-expander' : 'cascader-item-chevron';
      await userEvent.click(row(/repo/i, role));
      expect(part(row(/repo/i, role), slot)).toHaveAttribute('data-state', 'loading');
      await act(async () => reject(new Error('no')));
      expect(part(row(/repo/i, role), slot)).toHaveAttribute('data-state', 'error');
    },
  );
});

describe('labels and separators', () => {
  it('names a group by its label and falls back to plain text outside one', () => {
    render(
      <Single
        rows={
          <>
            <CascaderGroup className="extra">
              <CascaderLabel>Grouped</CascaderLabel>
            </CascaderGroup>
            <CascaderLabel style={{ color: 'red' }}>Alone</CascaderLabel>
            <CascaderSeparator />
          </>
        }
      />,
    );
    expect(screen.getByRole('group', { name: 'Grouped' })).toHaveClass('extra');
    expect(screen.getByText('Alone')).toHaveAttribute('data-slot', 'cascader-label');
    expect(document.querySelector('[data-slot="cascader-separator"]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
});

describe('a row re-enabled by the caller', () => {
  const shut: CascaderNode = { value: 'shut', label: 'Shut', disabled: true };

  it.each<'option' | 'button'>(['option', 'button'])('still refuses every press as a %s', (as) => {
    const onPathChange = vi.fn();
    const onValueChange = vi.fn();
    render(
      <Single
        selectable="any"
        onPathChange={onPathChange}
        onValueChange={onValueChange}
        rows={<CascaderItem as={as} node={shut} disabled={false} selectable />}
      />,
    );
    const element = screen.getByRole(as, { name: /shut/i });
    fireEvent.click(element);
    fireEvent.mouseUp(element);
    fireEvent.click(part(element, 'cascader-item-chevron'));
    expect(onPathChange).not.toHaveBeenCalled();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('navigates from the top when a hand-built trail row names no depth', () => {
    const onPathChange = vi.fn();
    const team: CascaderNode = { value: 'team', label: 'Team' };
    const { unmount } = render(
      <Single onPathChange={onPathChange} rows={<CascaderItem as="button" node={team} />} />,
    );
    fireEvent.click(trail(/team/i));
    expect(onPathChange).toHaveBeenLastCalledWith(['team'], { reason: 'drill' });
    unmount();
    render(
      <Single
        selectable="any"
        onPathChange={onPathChange}
        rows={<CascaderItem as="button" node={team} />}
      />,
    );
    fireEvent.click(part(trail(/team/i), 'cascader-item-chevron'));
    expect(onPathChange).toHaveBeenCalledTimes(2);
  });

  it('lets a mouseup through on a branch that may be committed', () => {
    const onMouseUp = vi.fn();
    render(
      <Single
        selectable="any"
        rows={<CascaderItem node={{ value: 'team', label: 'Team' }} onMouseUp={onMouseUp} />}
      />,
    );
    fireEvent.mouseUp(row(/team/i));
    expect(onMouseUp).toHaveBeenCalled();
  });

  it('swallows a mouseup on the tree expander', () => {
    const onValueChange = vi.fn();
    render(<Single mode="tree" selectable="any" onValueChange={onValueChange} />);
    fireEvent.mouseUp(part(row(/team/i, 'treeitem'), 'cascader-item-expander'));
    expect(onValueChange).not.toHaveBeenCalled();
  });
});
