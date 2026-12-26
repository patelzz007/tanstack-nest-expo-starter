import { Combobox as ComboboxPrimitive } from '@base-ui/react';
import {
  Cascader,
  CascaderChip,
  CascaderChips,
  CascaderContent,
  CascaderEmpty,
  CascaderList,
  CascaderPanel,
  CascaderStatus,
  CascaderTrigger,
  createCascader,
  createCascaderHighlightStore,
  useCascader,
  useCascaderActions,
  useCascaderAnchor,
  useCascaderHighlight,
  useCascaderRender,
  useCascaderSelection,
  useCascaderState,
  type CascaderActionsContextValue,
  type CascaderMultipleProps,
  type CascaderSingleProps,
  type CascaderStateContextValue,
} from '@repo/ui/components/cascader/cascader';
import { useCascaderLoadState } from '@repo/ui/components/cascader/cascader-async';
import { CascaderItems } from '@repo/ui/components/cascader/cascader-item';
import {
  createCascaderMoreNode,
  resetCascaderWarnings,
} from '@repo/ui/components/cascader/cascader-lib';
import { CascaderInput } from '@repo/ui/components/cascader/cascader-nav';
import type { CascaderNode, CascaderMode } from '@repo/ui/components/cascader/cascader-types';
import { CascaderVirtualItems } from '@repo/ui/components/cascader/cascader-virtual';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const leaf = (value: string, extra: Partial<CascaderNode> = {}): CascaderNode => ({
  value,
  label: value,
  ...extra,
});
const tree = (): CascaderNode[] => [
  leaf('fruit', { children: [leaf('apple'), leaf('pear'), leaf('rotten', { disabled: true })] }),
  leaf('veg', { children: [leaf('leek', { children: [leaf('baby-leek')] })] }),
  leaf('salt'),
  leaf('locked', { disabled: true, children: [leaf('key')] }),
];

const probe = () => {
  let held: { actions: CascaderActionsContextValue; state: CascaderStateContextValue } | undefined;
  const read = () => {
    if (!held) throw new Error('probe not mounted');
    return held;
  };
  const Probe = () => {
    held = { actions: useCascaderActions(), state: useCascaderState() };
    return null;
  };
  return {
    Probe,
    get actions() {
      return read().actions;
    },
    get state() {
      return read().state;
    },
    node: (value: string) => read().actions.resolveNode(value),
  };
};

const panel = (children?: ReactNode) => (
  <CascaderPanel>
    <CascaderInput />
    <CascaderEmpty />
    <CascaderList>
      <CascaderItems />
    </CascaderList>
    <CascaderStatus />
    {children}
  </CascaderPanel>
);

type Single = Partial<CascaderSingleProps>;
type Multi = Partial<Omit<CascaderMultipleProps, 'multiple'>>;

const single = (props: Single = {}, extra?: ReactNode) => (
  <Cascader inline items={tree()} {...props}>
    {panel(extra)}
  </Cascader>
);
const multi = (props: Multi = {}, extra?: ReactNode) => (
  <Cascader inline multiple items={tree()} {...props}>
    {panel(extra)}
  </Cascader>
);

const option = (name: RegExp) => screen.getByRole('option', { name });
const status = () => screen.getByRole('status');
const field = () => screen.getByRole('combobox');

let warn = vi.spyOn(console, 'warn');
beforeEach(() => {
  resetCascaderWarnings();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
const warnings = () => warn.mock.calls.map((call) => String(call.at(0)));

describe('hooks outside a cascader', () => {
  it('throw for actions and state, and fall back for render props and highlight', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(useCascaderActions)).toThrow(
      'useCascaderActions must be used within a Cascader',
    );
    expect(() => renderHook(useCascaderState)).toThrow(
      'useCascaderState must be used within a Cascader',
    );
    expect(renderHook(useCascaderRender).result.current).toEqual({});
    expect(renderHook(useCascaderHighlight).result.current).toEqual({ index: -1, value: null });
  });

  it('notifies highlight subscribers only on change, until they leave', () => {
    const store = createCascaderHighlightStore();
    const listener = vi.fn();
    const leave = store.subscribe(listener);
    store.set({ index: 1, value: 'a' });
    store.set({ index: 1, value: 'a' });
    store.set({ index: 1, value: 'b' });
    leave();
    store.set({ index: 2, value: 'c' });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('headless hooks', () => {
  it('expose the selection and remove or clear it', () => {
    const onValueChange = vi.fn();
    const Selection = () => {
      const selection = useCascaderSelection();
      const merged = useCascader();
      return (
        <>
          <p>{`${selection.count}|${selection.first?.label}|${selection.firstPath.length}|${selection.paths.length}|${selection.multiple}|${selection.isEmpty}|${merged.mode}`}</p>
          <button onClick={() => selection.remove('apple')}>remove</button>
          <button onClick={selection.clear}>clear</button>
        </>
      );
    };
    render(multi({ defaultValue: ['apple', 'salt'], onValueChange }, <Selection />));
    expect(screen.getByText('2|apple|2|2|true|false|drill')).toBeInTheDocument();
    fireEvent.click(screen.getByText('remove'));
    expect(onValueChange).toHaveBeenLastCalledWith(
      ['salt'],
      expect.objectContaining({ reason: 'deselect' }),
    );
    fireEvent.click(screen.getByText('clear'));
    expect(onValueChange).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ reason: 'clear', node: null, path: [] }),
    );
    expect(screen.getByText('0|undefined|0|0|true|true|drill')).toBeInTheDocument();
  });

  it('reads one level load state', () => {
    const Load = () => (
      <p>{`load:${String(useCascaderLoadState('fruit'))}:${String(useCascaderLoadState())}`}</p>
    );
    render(single({}, <Load />));
    expect(screen.getByText('load:null:null')).toBeInTheDocument();
  });

  it('reports the named level as loading while its fetch is out', () => {
    const Load = () => (
      <p>{`fruit:${String(useCascaderLoadState('fruit')?.loading)} root:${String(useCascaderLoadState())}`}</p>
    );
    const getChildren = () => new Promise<CascaderNode[]>(() => {});
    render(
      single(
        { items: [leaf('fruit', { hasChildren: true })], getChildren, defaultPath: ['fruit'] },
        <Load />,
      ),
    );
    expect(screen.getByText('fruit:true root:null')).toBeInTheDocument();
  });
});

describe('selection changes made through the actions', () => {
  it('diffs a replacement into node and reason, and ignores no change', () => {
    const onValueChange = vi.fn();
    const p = probe();
    render(multi({ defaultValue: ['apple'], onValueChange }, <p.Probe />));
    act(() => p.actions.setSelection(['apple']));
    expect(onValueChange).not.toHaveBeenCalled();
    act(() => p.actions.setSelection(['apple', 'ghost']));
    expect(onValueChange).toHaveBeenLastCalledWith(
      ['apple', 'ghost'],
      expect.objectContaining({
        reason: 'select',
        path: [expect.objectContaining({ value: 'ghost' })],
      }),
    );
    act(() => p.actions.setSelection(['ghost', 'apple']));
    expect(onValueChange).toHaveBeenLastCalledWith(
      ['ghost', 'apple'],
      expect.objectContaining({ reason: 'select', node: null }),
    );
    act(() => p.actions.setSelection(['apple', 'ghost'], 'deselect'));
    expect(onValueChange).toHaveBeenLastCalledWith(
      ['apple', 'ghost'],
      expect.objectContaining({ reason: 'deselect' }),
    );
    act(() => p.actions.setSelection(['apple', 'ghost', 'salt'], 'deselect'));
    act(() => p.actions.setSelection(['apple'], 'select'));
    expect(onValueChange).toHaveBeenLastCalledWith(
      ['apple'],
      expect.objectContaining({ reason: 'select' }),
    );
  });

  it('changes an uncontrolled value with no listener', () => {
    const p = probe();
    render(single({}, <p.Probe />));
    act(() => p.actions.commit(p.node('salt')));
    expect(p.state.selectedValues).toEqual(['salt']);
    act(() => p.actions.setSelection([]));
    expect(p.state.selectedValues).toEqual([]);
  });

  it('refuses a disabled select but allows removing a disabled value', () => {
    const p = probe();
    render(multi({ defaultValue: ['key'] }, <p.Probe />));
    act(() => p.actions.commit(p.node('rotten')));
    expect(p.state.selectedValues).toEqual(['key']);
    act(() => p.actions.commit(p.node('key')));
    expect(p.state.selectedValues).toEqual([]);
  });

  it('keeps the popup open and clears the query with closeOnSelect={false}', async () => {
    const onOpenChange = vi.fn();
    const onValueChange = vi.fn();
    render(
      <Cascader
        items={tree()}
        defaultOpen
        closeOnSelect={false}
        onOpenChange={onOpenChange}
        onValueChange={onValueChange}
      >
        <CascaderContent>{panel()}</CascaderContent>
      </Cascader>,
    );
    await userEvent.type(await screen.findByRole('combobox'), 'sal');
    await userEvent.click(option(/salt/));
    expect(onValueChange).toHaveBeenCalledWith('salt', expect.anything());
    expect(field()).toHaveValue('');
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('announces a refused pick at the max', async () => {
    const onValueChange = vi.fn();
    const p = probe();
    render(multi({ max: 1, defaultValue: ['salt'], onValueChange }, <p.Probe />));
    act(() => p.actions.commit(p.node('apple')));
    expect(status()).toHaveTextContent('Selection limit of 1 reached');
    await userEvent.click(option(/fruit/));
    await userEvent.click(option(/apple/));
    expect(onValueChange).not.toHaveBeenCalled();
    act(() => p.actions.commit(p.node('salt')));
    expect(onValueChange).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ reason: 'deselect' }),
    );
  });

  it('cascades a subtree, says how much followed, and refuses one over the max', () => {
    const onValueChange = vi.fn();
    const p = probe();
    render(multi({ cascade: true, selectable: 'any', max: 4, onValueChange }, <p.Probe />));
    act(() => p.actions.commit(p.node('fruit')));
    expect(p.state.selectedValues.toSorted()).toEqual(['apple', 'fruit', 'pear']);
    expect(status()).toHaveTextContent('fruit selected, 2 items followed');
    act(() => p.actions.commit(p.node('veg')));
    expect(status()).toHaveTextContent('Selection limit of 4 reached');
    act(() => p.actions.commit(p.node('salt')));
    expect(p.state.selectedValues).toContain('salt');
    act(() => p.actions.commit(p.node('fruit')));
    expect(status()).toHaveTextContent('fruit deselected, 2 items followed');
    expect(p.actions.isIndeterminate(p.node('fruit'))).toBe(false);
    expect(p.actions.selectedDescendantCount(p.node('fruit'))).toBe(0);
  });

  it('names a swept node by value when it has no label', () => {
    const p = probe();
    const bare = leaf('box', { children: [leaf('item')] });
    Reflect.deleteProperty(bare, 'label');
    render(multi({ items: [bare], cascade: true, selectable: 'any' }, <p.Probe />));
    act(() => p.actions.commit(p.node('box')));
    expect(status()).toHaveTextContent('box selected');
  });

  it('runs a row press through the cascade, both ways', async () => {
    const onValueChange = vi.fn();
    render(multi({ cascade: true, selectable: 'any', onValueChange }));
    await userEvent.click(option(/fruit/));
    expect(onValueChange).toHaveBeenLastCalledWith(
      expect.arrayContaining(['fruit', 'apple', 'pear']),
      expect.anything(),
    );
    await userEvent.click(option(/fruit/));
    expect(onValueChange).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ reason: 'deselect' }),
    );
  });
});

describe('presses Base UI reports that the cascader vetoes', () => {
  it.each([false, true])(
    'never commits the paging row or a disabled node (multiple: %s)',
    async (multiple) => {
      const p = probe();
      for (const node of [createCascaderMoreNode('fruit'), leaf('locked', { disabled: true })]) {
        const onPathChange = vi.fn();
        const view = render(
          <Cascader
            inline
            items={tree()}
            {...(multiple ? { multiple: true } : null)}
            onPathChange={onPathChange}
          >
            <CascaderList>
              <ComboboxPrimitive.Item value={node}>raw</ComboboxPrimitive.Item>
            </CascaderList>
            <p.Probe />
          </Cascader>,
        );
        await userEvent.click(screen.getByRole('option'));
        expect(p.state.selectedValues).toEqual([]);
        expect(onPathChange).not.toHaveBeenCalled();
        view.unmount();
      }
    },
  );

  it.each([false, true])(
    'drills instead of selecting an unselectable branch (multiple: %s)',
    async (multiple) => {
      const p = probe();
      render(
        <Cascader inline items={tree()} {...(multiple ? { multiple: true } : null)}>
          <CascaderList>
            <ComboboxPrimitive.Item value={tree().at(0)}>raw</ComboboxPrimitive.Item>
          </CascaderList>
          <p.Probe />
        </Cascader>,
      );
      await userEvent.click(screen.getByRole('option'));
      expect(p.state.selectedValues).toEqual([]);
      expect(p.state.path).toEqual(['fruit']);
    },
  );
});

describe('navigation', () => {
  it('pushes, pops, jumps and toggles through the actions', () => {
    const onPathChange = vi.fn();
    const p = probe();
    render(single({ onPathChange }, <p.Probe />));
    act(() => p.actions.popLevel());
    act(() => p.actions.pushLevel('veg'));
    act(() => p.actions.navigateAt(p.node('leek'), 1));
    expect(p.state.path).toEqual(['veg', 'leek']);
    act(() => p.actions.goToDepth(-1));
    expect(p.state.path).toEqual([]);
    act(() => p.actions.navigateAt(p.node('locked'), 0));
    act(() => p.actions.navigate(p.node('locked')));
    expect(p.state.path).toEqual([]);
    act(() => p.actions.setPath(['fruit']));
    expect(onPathChange).toHaveBeenLastCalledWith(['fruit'], { reason: 'external' });
    act(() => p.actions.toggleExpanded('a'));
    act(() => p.actions.toggleExpanded('b'));
    act(() => p.actions.toggleExpanded('a'));
    expect([...p.state.expanded]).toEqual(['b']);
    expect(p.actions.getIndex()).toBe(p.state.index);
    expect(p.actions.getState()).toBe(p.state);
    expect(p.actions.getHighlighted()).toBeNull();
  });

  it('expands in a tree where drill mode would navigate', () => {
    const p = probe();
    render(single({ mode: 'tree' }, <p.Probe />));
    act(() => p.actions.navigateAt(p.node('veg'), 0));
    expect([...p.state.expanded]).toEqual(['veg']);
    act(() => p.actions.navigate(p.node('veg')));
    expect([...p.state.expanded]).toEqual([]);
  });

  it('drills into a search hit with its own trail, or stays put when already there', async () => {
    const onPathChange = vi.fn();
    const p = probe();
    render(single({ searchScope: 'global', defaultPath: ['fruit'], onPathChange }, <p.Probe />));
    const search = async (text: string) => {
      act(() => p.actions.setQuery(text));
      await act(async () => {});
    };
    await search('leek');
    act(() => p.actions.navigate(p.node('leek')));
    expect(p.state.path).toEqual(['veg', 'leek']);
    expect(p.state.query).toBe('');
    onPathChange.mockClear();
    await search('leek');
    act(() => p.actions.navigate(p.node('leek')));
    expect(onPathChange).not.toHaveBeenCalled();
    expect(p.state.query).toBe('');
    await search('fruit');
    act(() => p.actions.navigate(p.node('fruit')));
    expect(p.state.path).toEqual(['fruit']);
    await search('veg');
    act(() => p.actions.setPath(['fruit']));
    act(() => p.actions.navigate(p.node('veg')));
    expect(p.state.path).toEqual(['veg']);
  });

  it('rebuilds the index for new items', () => {
    const p = probe();
    const view = render(single({ items: [leaf('one')] }, <p.Probe />));
    view.rerender(single({ items: [leaf('two')] }, <p.Probe />));
    expect(p.state.renderedItems.map((n) => n.value)).toEqual(['two']);
  });

  it('republishes actions only when labels or footer actions say something new', () => {
    const p = probe();
    const view = render(single({ labels: { back: 'A' }, actions: [{ label: 'x' }] }, <p.Probe />));
    const first = p.actions.labels;
    const firstActions = p.actions.actions;
    view.rerender(single({ labels: { back: 'A' }, actions: [{ label: 'x' }] }, <p.Probe />));
    expect(p.actions.labels).toBe(first);
    expect(p.actions.actions).toBe(firstActions);
    view.rerender(single({ labels: { back: 'B' }, actions: [{ label: 'y' }] }, <p.Probe />));
    expect(p.actions.labels.back).toBe('B');
    expect(p.actions.actions.at(0)?.label).toBe('y');
    view.rerender(
      single(
        { labels: { back: 'B', retry: 'R' }, actions: [{ label: 'y' }, { label: 'z' }] },
        <p.Probe />,
      ),
    );
    expect(p.actions.actions).toHaveLength(2);
    view.rerender(single({}, <p.Probe />));
    expect(p.actions.actions).toEqual([]);
    expect(p.actions.labels.back).toBe('Back');
  });

  it('lets a controlled parent decline a change and ask again', () => {
    const onValueChange = vi.fn();
    const onInputValueChange = vi.fn();
    const p = probe();
    render(
      single({ value: 'salt', onValueChange, inputValue: '', onInputValueChange }, <p.Probe />),
    );
    act(() => p.actions.commit(p.node('apple')));
    act(() => p.actions.commit(p.node('apple')));
    expect(onValueChange).toHaveBeenCalledTimes(2);
    act(() => p.actions.setQuery(''));
    expect(onInputValueChange).not.toHaveBeenCalled();
    act(() => {
      p.actions.setQuery('a');
      p.actions.setQuery('a');
    });
    expect(onInputValueChange).toHaveBeenCalledWith('a');
  });
});

describe('lazy navigation', () => {
  const lazy = () => [leaf('repo', { hasChildren: true }), leaf('wiki', { hasChildren: true })];
  const server = () => {
    const pending: { resolve: (items: CascaderNode[]) => void; reject: (error: Error) => void }[] =
      [];
    const getChildren = () =>
      new Promise<CascaderNode[]>((resolve, reject) => {
        pending.push({ resolve, reject });
      });
    const answer = async (work: (request: (typeof pending)[number]) => void) => {
      await act(async () => {});
      const request = pending.shift();
      if (!request) throw new Error('nothing pending');
      await act(async () => work(request));
    };
    return { getChildren, answer };
  };

  it.each<CascaderMode>(['drill', 'columns', 'tree'])(
    'waits for the children in %s mode, keeping a failed press',
    async (mode) => {
      const api = server();
      const p = probe();
      render(single({ items: lazy(), getChildren: api.getChildren, mode }, <p.Probe />));
      act(() => p.actions.navigate(p.node('repo')));
      expect(status()).toHaveTextContent('Loading...');
      await api.answer((request) => request.reject(new Error('x')));
      expect(status()).toHaveTextContent('Could not load items.');
      expect(p.state.path).toEqual([]);
      act(() => p.actions.navigate(p.node('repo')));
      await api.answer((request) => request.resolve([leaf('readme')]));
      if (mode === 'tree') expect([...p.state.expanded]).toEqual(['repo']);
      else expect(p.state.path).toEqual(['repo']);
    },
  );

  it('holds a press made at a depth', async () => {
    const api = server();
    const p = probe();
    render(single({ items: lazy(), getChildren: api.getChildren, mode: 'columns' }, <p.Probe />));
    act(() => p.actions.navigateAt(p.node('wiki'), 0));
    expect(p.state.path).toEqual([]);
    await api.answer((request) => request.resolve([]));
    expect(p.state.path).toEqual(['wiki']);
  });

  it('holds a search hit and swaps in its trail when the children land', async () => {
    const api = server();
    const p = probe();
    render(
      single({ items: lazy(), getChildren: api.getChildren, searchScope: 'deep' }, <p.Probe />),
    );
    act(() => p.actions.setQuery('wiki'));
    act(() => p.actions.navigate(p.node('wiki')));
    expect(p.state.path).toEqual([]);
    expect(p.state.query).toBe('wiki');
    await api.answer((request) => request.resolve([]));
    expect(p.state.path).toEqual(['wiki']);
    expect(p.state.query).toBe('');
  });

  it('drops a held press on going back, and on a target disabled meanwhile', async () => {
    const api = server();
    const p = probe();
    const view = render(single({ items: lazy(), getChildren: api.getChildren }, <p.Probe />));
    act(() => p.actions.navigate(p.node('repo')));
    act(() => p.actions.goToDepth(0));
    await api.answer((request) => request.resolve([]));
    expect(p.state.path).toEqual([]);

    act(() => p.actions.navigate(p.node('wiki')));
    view.rerender(
      single(
        {
          items: [leaf('wiki', { hasChildren: true, disabled: true })],
          getChildren: api.getChildren,
        },
        <p.Probe />,
      ),
    );
    await api.answer((request) => request.resolve([]));
    expect(p.state.path).toEqual([]);
  });

  it('drops a held press when the popup closes', async () => {
    const api = server();
    const p = probe();
    const view = (open: boolean) => (
      <Cascader items={lazy()} getChildren={api.getChildren} open={open}>
        <p.Probe />
      </Cascader>
    );
    const rendered = render(view(true));
    act(() => p.actions.navigate(p.node('repo')));
    rendered.rerender(view(false));
    await api.answer((request) => request.resolve([leaf('readme')]));
    expect(p.state.path).toEqual([]);
  });

  it('adds a paging row to levels, trail columns and tree branches', async () => {
    const getChildren = vi.fn(async (node: CascaderNode | null) => ({
      items: node
        ? [leaf(`${node.value}-1`, { hasChildren: true })]
        : [leaf('root', { hasChildren: true })],
      nextCursor: 'n',
    }));
    const p = probe();
    const view = render(single({ items: [], getChildren, mode: 'columns' }, <p.Probe />));
    await screen.findByRole('option', { name: /root/ });
    act(() => p.actions.navigate(p.node('root')));
    await waitFor(() => expect(p.state.path).toEqual(['root']));
    expect(p.state.columns.map((column) => column.items.length)).toEqual([2, 2]);
    view.unmount();

    render(single({ items: [], getChildren, mode: 'tree' }, <p.Probe />));
    await screen.findByRole('treeitem', { name: /root/ });
    act(() => p.actions.navigate(p.node('root')));
    await waitFor(() =>
      expect(p.state.treeRows.map((row) => row.node.label)).toEqual(['root', 'root-1', '', '']),
    );
    act(() => p.actions.setQuery('root'));
    expect(p.state.treeRows.map((row) => row.node.value)).toEqual(['root', 'root-1']);
  });

  it('shows the loading and error rows of a branch with no children yet', async () => {
    const api = server();
    const p = probe();
    render(
      single(
        { items: lazy(), getChildren: api.getChildren, mode: 'tree', defaultExpanded: ['repo'] },
        <p.Probe />,
      ),
    );
    expect(p.state.treeRows).toHaveLength(3);
    await api.answer((request) => request.reject(new Error('x')));
    expect(screen.getByRole('treeitem', { name: /could not load/i })).toBeInTheDocument();
  });

  it('keeps resolved chain branches stable and lists them while a level pages', async () => {
    const resolveValue = async () => [leaf('root'), leaf('mid'), leaf('end')];
    const getChildren = async () => ({ items: [leaf('other')], nextCursor: 'n' });
    const p = probe();
    render(
      single(
        {
          items: [leaf('root', { hasChildren: true })],
          resolveValue,
          getChildren,
          defaultValue: 'end',
        },
        <p.Probe />,
      ),
    );
    await waitFor(() => expect(p.state.index.parentOf.get('end')).toBe('mid'));
    act(() => p.actions.pushLevel('root'));
    await waitFor(() =>
      expect(p.state.renderedItems.map((n) => n.value).slice(0, 1)).toEqual(['other']),
    );
    expect(p.state.renderedItems.at(-1)?.value).toBe('mid');
  });

  it('invalidates a level so it is fetched again', async () => {
    const getChildren = vi.fn(async () => [leaf('a')]);
    const p = probe();
    render(single({ items: [], getChildren }, <p.Probe />));
    await screen.findByRole('option');
    act(() => p.actions.invalidateLevel(null));
    await waitFor(() => expect(getChildren).toHaveBeenCalledTimes(2));
  });
});

describe('the popup', () => {
  const popup = (props: Single = {}, extra?: ReactNode) => (
    <Cascader items={tree()} {...props}>
      <CascaderTrigger aria-label="Food">open</CascaderTrigger>
      <CascaderContent>{panel(extra)}</CascaderContent>
    </Cascader>
  );
  const trigger = () => screen.getByRole('combobox', { name: 'Food' });

  it('opens onto the level holding the selection and reports why it changed', async () => {
    const onOpenChange = vi.fn();
    const onPathChange = vi.fn();
    render(popup({ defaultValue: 'apple', onOpenChange, onPathChange }));
    await userEvent.click(trigger());
    await waitFor(() =>
      expect(onOpenChange).toHaveBeenLastCalledWith(true, { reason: 'trigger-press' }),
    );
    expect(onPathChange).toHaveBeenLastCalledWith(['fruit'], { reason: 'reveal' });
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenLastCalledWith(false, { reason: 'escape-key' });
  });

  it('opens at the root with no selection, and stays put without revealSelected', async () => {
    const onPathChange = vi.fn();
    const first = render(popup({ onPathChange, defaultPath: ['veg'] }));
    await userEvent.click(trigger());
    await waitFor(() => expect(onPathChange).toHaveBeenLastCalledWith([], { reason: 'reveal' }));
    first.unmount();
    onPathChange.mockClear();
    const second = render(popup({ onPathChange, revealSelected: false, defaultValue: 'apple' }));
    await userEvent.click(trigger());
    await screen.findByRole('dialog');
    second.unmount();
    render(popup({ onPathChange, mode: 'tree', defaultValue: 'apple' }));
    await userEvent.click(trigger());
    await screen.findByRole('dialog');
    expect(onPathChange).not.toHaveBeenCalled();
  });

  it('disables the trigger', () => {
    render(popup({ disabled: true }));
    expect(trigger()).toBeDisabled();
  });
});

describe('announcements', () => {
  it('says the level, the root, a tree toggle and a debounced result count', async () => {
    const p = probe();
    const view = render(single({}, <p.Probe />));
    expect(status()).toHaveTextContent('Top level, 4 items');
    act(() => p.actions.pushLevel('fruit'));
    expect(status()).toHaveTextContent('fruit, level 2, 3 items');
    act(() => p.actions.popLevel());
    vi.useFakeTimers();
    act(() => p.actions.setQuery('sa'));
    await act(async () => void vi.advanceTimersByTimeAsync(200));
    expect(status()).toHaveTextContent('1 result');
    act(() => p.actions.setQuery('zzz'));
    await act(async () => void vi.advanceTimersByTimeAsync(200));
    expect(status()).toHaveTextContent('No results found.');
    vi.useRealTimers();
    view.unmount();

    render(single({ mode: 'tree' }, <p.Probe />));
    act(() => p.actions.toggleExpanded('fruit'));
    expect(status()).toHaveTextContent('fruit expanded, 3 items');
    act(() => p.actions.toggleExpanded('fruit'));
    expect(status()).toHaveTextContent('fruit collapsed');
    act(() => p.actions.toggleExpanded('ghost'));
    expect(status()).toHaveTextContent('Top level, 4 items');
  });

  it('counts deep and tree matches, with a custom matcher', async () => {
    const p = probe();
    const filter = (node: CascaderNode, query: string) => node.value.endsWith(query);
    const view = render(single({ searchScope: 'deep', filter }, <p.Probe />));
    vi.useFakeTimers();
    act(() => p.actions.setQuery('leek'));
    await act(async () => void vi.advanceTimersByTimeAsync(200));
    expect(status()).toHaveTextContent('2 results');
    view.unmount();
    vi.useRealTimers();
    render(single({ mode: 'tree', filter }, <p.Probe />));
    vi.useFakeTimers();
    act(() => p.actions.setQuery('leek'));
    await act(async () => void vi.advanceTimersByTimeAsync(200));
    expect(status()).toHaveTextContent('2 results');
  });

  it('says nothing while closed', () => {
    render(
      <Cascader items={tree()}>
        <CascaderStatus />
      </Cascader>,
    );
    expect(status()).toHaveTextContent('');
  });

  it('tells a first load from a next page and a server search', async () => {
    const getChildren = vi
      .fn()
      .mockResolvedValueOnce({ items: [leaf('a')], nextCursor: 'n' })
      .mockReturnValue(new Promise(() => {}));
    const onSearch = () => new Promise<CascaderNode[]>(() => {});
    const p = probe();
    render(single({ items: [], getChildren, onSearch, searchDebounce: 0 }, <p.Probe />));
    expect(status()).toHaveTextContent('Loading...');
    await screen.findByRole('option', { name: /^a/ });
    act(() => p.actions.loadMore('\u0000root'));
    await waitFor(() => expect(status()).toHaveTextContent('Loading more...'));
    act(() => p.actions.setQuery('q'));
    expect(status()).toHaveTextContent('Searching...');
  });

  it('shows the search failure with its own retry, then the level one', async () => {
    const onSearch = vi
      .fn()
      .mockRejectedValueOnce(new Error('s'))
      .mockReturnValue(new Promise(() => {}));
    const p = probe();
    render(single({ onSearch, searchDebounce: 0 }, <p.Probe />));
    act(() => p.actions.setQuery('q'));
    await waitFor(() => expect(status()).toHaveTextContent('Could not load items.'));
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onSearch).toHaveBeenCalledTimes(2);
    expect(document.querySelector('[data-slot="cascader-empty"]')).toHaveAttribute(
      'data-state',
      'loading',
    );
  });

  it('retries the level on screen when its load failed', async () => {
    const getChildren = vi
      .fn()
      .mockRejectedValueOnce(new Error('l'))
      .mockReturnValue(new Promise(() => {}));
    render(single({ items: [], getChildren }));
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(getChildren).toHaveBeenCalledTimes(2);
  });

  it('retries a level under a query with no server search', async () => {
    const getChildren = vi
      .fn()
      .mockRejectedValueOnce(new Error('l'))
      .mockReturnValue(new Promise(() => {}));
    render(
      single({
        items: [leaf('p', { hasChildren: true })],
        getChildren,
        defaultPath: ['p'],
        defaultInputValue: 'q',
      }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(getChildren).toHaveBeenCalledTimes(2);
  });

  it('accepts custom empty and status content', () => {
    render(
      <Cascader inline items={[]}>
        <CascaderEmpty skeletonRows={3}>nothing here</CascaderEmpty>
        <CascaderStatus>said</CascaderStatus>
      </Cascader>,
    );
    expect(document.querySelector('[data-slot="cascader-empty"]')).toHaveTextContent(
      'nothing here',
    );
    expect(status()).toHaveTextContent('said');
  });
});

describe('virtualize', () => {
  it('complains when nothing can window', () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(single({ virtualize: true }));
    act(() => void vi.advanceTimersByTime(1));
    expect(error).toHaveBeenCalledWith(expect.stringContaining('no windowing renderer'));
  });

  it('stays quiet in production, and unlatches when the renderer leaves', () => {
    const p = probe();
    const view = (windowed: boolean, virtualize = true) => (
      <Cascader inline items={tree()} virtualize={virtualize}>
        <CascaderList>{windowed ? <CascaderVirtualItems /> : <CascaderItems />}</CascaderList>
        <p.Probe />
      </Cascader>
    );
    const rendered = render(view(true));
    expect(p.actions.virtualized).toBe(true);
    act(() => p.actions.pushLevel('fruit'));
    expect(p.actions.virtualized).toBe(true);
    rendered.rerender(view(false));
    expect(p.actions.virtualized).toBe(false);
    act(() => p.actions.popLevel());
    rendered.rerender(view(true, false));
    expect(p.actions.virtualized).toBe(false);
    act(() => p.actions.pushLevel('veg'));
    expect(p.actions.virtualized).toBe(false);
    expect(option(/leek/)).toBeInTheDocument();
    rendered.unmount();

    vi.stubEnv('NODE_ENV', 'production');
    const error = vi.spyOn(console, 'error');
    render(view(false));
    expect(error).not.toHaveBeenCalled();
  });
});

describe('the list, the trigger, the panel and the content', () => {
  it('names the list after the level and publishes the height cap', () => {
    const p = probe();
    const shell = () => document.querySelector<HTMLElement>('[data-slot="cascader-list-shell"]');
    render(
      <Cascader inline items={tree()} maxHeight={120} searchScope="global" defaultPath={['fruit']}>
        <CascaderList />
        <p.Probe />
      </Cascader>,
    );
    expect(screen.getByRole('listbox', { name: 'fruit' })).toBeInTheDocument();
    expect(shell()?.style.getPropertyValue('--cascader-max-height')).toBe('120px');
    act(() => p.actions.setQuery('a'));
    expect(screen.getByRole('listbox', { name: 'Top level' })).toBeInTheDocument();
  });

  it('takes a list cap of its own over none', () => {
    render(
      <Cascader inline items={tree()}>
        <CascaderList maxHeight="50vh" style={{ color: 'red' }} />
      </Cascader>,
    );
    const shell = document.querySelector<HTMLElement>('[data-slot="cascader-list-shell"]');
    expect(shell?.style.getPropertyValue('--cascader-max-height')).toBe('50vh');
    expect(shell?.style.color).toBe('red');
  });

  it('warns once about an unnamed trigger, and accepts every way of naming it', () => {
    const ref = createRef<HTMLButtonElement>();
    const calls = vi.fn();
    const items = tree();
    render(
      <>
        <label htmlFor="by-for">For</label>
        <Cascader items={items} id="by-for">
          <CascaderTrigger ref={ref} showIcon={false} />
        </Cascader>
        <label>
          Wrapping
          <Cascader items={items}>
            <CascaderTrigger ref={calls} />
          </Cascader>
        </label>
        <Cascader items={items}>
          <CascaderTrigger aria-labelledby="x" />
        </Cascader>
      </>,
    );
    expect(ref.current?.tagName).toBe('BUTTON');
    expect(calls).toHaveBeenCalled();
    expect(warnings()).toEqual([]);
    render(
      <Cascader items={items} invalid id="unlabelled">
        <CascaderTrigger />
      </Cascader>,
    );
    expect(warnings().join()).toContain('no accessible name');
    expect(screen.getAllByRole('combobox').at(-1)).toHaveAttribute('aria-invalid', 'true');
    vi.stubEnv('NODE_ENV', 'production');
    resetCascaderWarnings();
    render(
      <Cascader items={items}>
        <CascaderTrigger />
      </Cascader>,
    );
    expect(warnings()).toHaveLength(1);
  });

  it('wires the form props through to the hidden input', () => {
    const inputRef = createRef<HTMLInputElement>();
    render(
      <form id="f">
        <Cascader
          items={tree()}
          name="food"
          form="f"
          id="c"
          required
          readOnly
          inputRef={inputRef}
          defaultValue="salt"
        >
          <CascaderTrigger aria-label="Food" />
        </Cascader>
      </form>,
    );
    expect(inputRef.current).toHaveAttribute('name', 'food');
    expect(inputRef.current).toHaveValue('salt');
    expect(inputRef.current).toBeRequired();
    expect(inputRef.current).toHaveAttribute('readonly');
    expect(screen.getByRole('combobox', { name: 'Food' })).toHaveAttribute('id', 'c');
  });

  it('passes positioner options through, chains the ref and focuses the field', async () => {
    const ref = createRef<HTMLDivElement>();
    const calls = vi.fn();
    const container = document.body.appendChild(document.createElement('section'));
    const view = render(
      <Cascader items={tree()} defaultOpen>
        <CascaderContent
          ref={ref}
          container={container}
          collisionBoundary={document.body}
          collisionPadding={2}
          sticky
          positionMethod="fixed"
        >
          {panel()}
        </CascaderContent>
      </Cascader>,
    );
    expect(container).toContainElement(ref.current);
    view.unmount();
    render(
      <Cascader items={tree()}>
        <CascaderTrigger aria-label="Food" />
        <CascaderContent ref={calls}>{panel()}</CascaderContent>
      </Cascader>,
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'Food' }));
    await screen.findByRole('dialog');
    await waitFor(() => expect(screen.getAllByRole('combobox').at(-1)).toHaveFocus());
    expect(calls).toHaveBeenCalled();
    container.remove();
  });

  it('focuses the popup itself on touch, and copes without a field', async () => {
    const touched = render(
      <Cascader items={tree()}>
        <CascaderTrigger aria-label="Food" />
        <CascaderContent>{panel()}</CascaderContent>
      </Cascader>,
    );
    const trigger = screen.getByRole('combobox', { name: 'Food' });
    fireEvent.pointerDown(trigger, { pointerType: 'touch' });
    fireEvent.touchStart(trigger);
    fireEvent.mouseDown(trigger);
    fireEvent.click(trigger, { detail: 1, pointerType: 'touch' });
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog).toHaveFocus());
    touched.unmount();
    render(
      <Cascader items={tree()}>
        <CascaderTrigger aria-label="Bare" />
        <CascaderContent>bare</CascaderContent>
      </Cascader>,
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'Bare' }));
    expect(await screen.findByText('bare')).toBeInTheDocument();
  });

  it('moves Tab past the scroll area and lets it leave at the ends', () => {
    const onKeyDown = vi.fn();
    render(
      <Cascader inline items={tree()}>
        <CascaderPanel onKeyDown={onKeyDown}>
          <button>first</button>
          <span data-testid="text">text</span>
          <button>last</button>
        </CascaderPanel>
      </Cascader>,
    );
    const first = screen.getByText('first');
    const last = screen.getByText('last');
    expect(fireEvent.keyDown(first, { key: 'Tab' })).toBe(false);
    expect(last).toHaveFocus();
    expect(fireEvent.keyDown(last, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(first).toHaveFocus();
    expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(first, { key: 'Tab', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(first, { key: 'Tab', altKey: true })).toBe(true);
    expect(fireEvent.keyDown(first, { key: 'Tab', metaKey: true })).toBe(true);
    expect(fireEvent.keyDown(first, { key: 'a' })).toBe(true);
    onKeyDown.mockImplementation((event: KeyboardEvent) => event.preventDefault());
    first.focus();
    fireEvent.keyDown(first, { key: 'Tab' });
    expect(first).toHaveFocus();
  });

  it('ignores a Tab that bubbles from a portal outside the panel', () => {
    render(
      <Cascader inline items={tree()}>
        <CascaderPanel>{createPortal(<button>portal</button>, document.body)}</CascaderPanel>
      </Cascader>,
    );
    expect(fireEvent.keyDown(screen.getByText('portal'), { key: 'Tab' })).toBe(true);
  });
});

describe('chips', () => {
  const chips = (props: Multi = {}, chipProps: Parameters<typeof CascaderChips>[0] = {}) => (
    <Cascader multiple items={tree()} {...props}>
      <CascaderChips {...chipProps} />
    </Cascader>
  );
  const labels = () =>
    [...document.querySelectorAll('[data-slot="cascader-chip"]')].map((c) => c.textContent);
  const remove = (name: string) => screen.getByRole('button', { name: `Remove ${name}` });

  it('shows the placeholder, then one removable chip per value', async () => {
    const onValueChange = vi.fn();
    const view = render(chips({}, { placeholder: 'Pick some' }));
    expect(screen.getByText('Pick some')).toBeInTheDocument();
    view.unmount();
    render(chips({ defaultValue: ['apple', 'salt'], onValueChange }));
    expect(labels()).toEqual(['apple', 'salt']);
    await userEvent.click(remove('salt'));
    expect(onValueChange).toHaveBeenLastCalledWith(['apple'], expect.anything());
  });

  it('prefixes the path only where two labels collide, and marks invalid', () => {
    const items = [
      leaf('a', { children: [leaf('a1', { label: 'Same' })] }),
      leaf('b', { children: [leaf('b1', { label: 'Same' })] }),
    ];
    render(
      <Cascader multiple invalid items={items} defaultValue={['a1', 'b1']}>
        <CascaderChips />
      </Cascader>,
    );
    expect(labels()).toEqual(['a / Same', 'b / Same']);
    expect(document.querySelector('[data-slot="cascader-chips"]')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('condenses a branch to one chip whose removal takes the closure', async () => {
    const onValueChange = vi.fn();
    render(
      chips(
        {
          cascade: true,
          selectable: 'any',
          defaultValue: ['fruit', 'apple', 'pear', 'salt'],
          onValueChange,
        },
        { strategy: 'parent' },
      ),
    );
    expect(labels()).toEqual(['fruit', 'salt']);
    await userEvent.click(remove('fruit'));
    expect(onValueChange).toHaveBeenLastCalledWith(
      ['salt'],
      expect.objectContaining({ reason: 'deselect' }),
    );
    const chip = document.querySelector('[data-slot="cascader-chip"]');
    if (!chip) throw new Error('no chip');
    fireEvent.keyDown(chip, { key: 'a' });
    fireEvent.keyDown(chip, { key: 'Delete' });
    expect(onValueChange).toHaveBeenLastCalledWith([], expect.anything());
  });

  it('accepts its own content, plain or from the resolved nodes', () => {
    const view = render(chips({ defaultValue: ['salt'] }, { children: <i>mine</i> }));
    expect(screen.getByText('mine')).toBeInTheDocument();
    view.unmount();
    render(
      chips({ defaultValue: ['salt'] }, { children: (nodes) => <i>{nodes.length} picked</i> }),
    );
    expect(screen.getByText('1 picked')).toBeInTheDocument();
  });

  it('renders a read-only chip with custom content, and anchors the popup', () => {
    const Anchored = () => {
      const anchor = useCascaderAnchor();
      return (
        <Cascader multiple items={tree()} defaultOpen>
          <CascaderChips ref={anchor}>
            <CascaderChip node={leaf('salt')} showRemove={false}>
              custom
            </CascaderChip>
          </CascaderChips>
          <CascaderContent anchor={anchor}>anchored</CascaderContent>
        </Cascader>
      );
    };
    render(<Anchored />);
    expect(screen.getByText('custom')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument();
    expect(screen.getByText('anchored')).toBeInTheDocument();
  });

  it('warns on a single select, but not in production', () => {
    render(
      <Cascader items={tree()}>
        <CascaderChips />
      </Cascader>,
    );
    expect(warnings().join()).toContain('without `multiple`');
    warn.mockClear();
    resetCascaderWarnings();
    vi.stubEnv('NODE_ENV', 'production');
    render(
      <Cascader items={tree()}>
        <CascaderChips />
      </Cascader>,
    );
    expect(warnings()).toEqual([]);
  });
});

describe('development warnings', () => {
  it('names every silent misconfiguration', () => {
    render(
      single({
        items: [leaf('dup'), leaf('dup')],
        cascade: true,
        max: undefined,
        searchScope: 'deep',
        mode: 'tree',
        path: [],
        onSearch: async () => [],
      }),
    );
    const said = warnings().join('\n');
    expect(said).toContain('Duplicate node value "dup"');
    expect(said).toContain('`cascade` does nothing without `multiple`');
    expect(said).toContain('`path` does nothing');
    expect(said).toContain('`searchScope="deep"` does nothing');
    expect(said).toContain('`onSearch` does nothing');
  });

  it('covers cycles, leaf cascade, indicator, max, expanded, global and value shapes', () => {
    const parents = new Map([
      ['a', 'b'],
      ['b', 'a'],
    ]);
    render(
      multi({
        items: [leaf('a'), leaf('b')],
        getParent: (n) => parents.get(n.value),
        cascade: true,
        indicator: false,
      }),
    );
    render(single(Object.assign({ defaultExpanded: [] }, { max: undefined })));
    render(single({ mode: 'tree', searchScope: 'global', expanded: [] }));
    render(single(Object.assign({ value: 'x' }, { value: ['x'] })));
    render(single(Object.assign({ defaultExpanded: [] }, { onExpandedChange: () => {} })));
    render(multi(Object.assign({ value: ['x'] }, { value: 'x' })));
    const capped: Single = {};
    render(single(Object.assign(capped, { max: 2 })));
    const said = warnings().join('\n');
    for (const part of [
      'on a cycle',
      '`cascade` does nothing while',
      '`indicator={false}` does nothing',
      '`max` does nothing',
      '`expanded` only does something',
      '`searchScope="global"` does nothing',
      '`value` is an array',
      '`value` is a string',
    ]) {
      expect(said).toContain(part);
    }
  });

  it('warns when a prop switches between controlled and not, never in production', () => {
    const view = render(single({ value: 'salt' }));
    view.rerender(single({}));
    view.rerender(single({ value: 'salt' }));
    expect(warnings().join('\n')).toContain('switched from controlled to uncontrolled');
    expect(warnings().join('\n')).not.toContain('uncontrolled to controlled');
    warn.mockClear();
    resetCascaderWarnings();
    view.rerender(single({}));
    expect(warnings().join()).toContain('switched from controlled to uncontrolled');
    view.unmount();

    warn.mockClear();
    vi.stubEnv('NODE_ENV', 'production');
    const quiet = render(single({ value: 'salt', items: [leaf('d'), leaf('d')], cascade: true }));
    quiet.rerender(single({ items: [leaf('d')] }));
    expect(warnings()).toEqual([]);
  });
});

describe('root corners', () => {
  it('leaves an unknown selected value out of the resolved nodes', () => {
    const Selected = () => (
      <p>{`${useCascaderSelection().count}/${useCascaderSelection().selected.length}`}</p>
    );
    render(single({ value: 'ghost' }, <Selected />));
    expect(screen.getByText('1/0')).toBeInTheDocument();
  });

  it('reads null from untyped code as no selection', () => {
    const p = probe();
    render(single(Object.assign({ value: 'x' }, { value: null }), <p.Probe />));
    expect(p.state.selectedValues).toEqual([]);
  });

  it('reports a cleared single selection as an empty string', () => {
    const onValueChange = vi.fn();
    const p = probe();
    render(single({ defaultValue: 'salt', onValueChange }, <p.Probe />));
    act(() => p.actions.setSelection([], 'clear'));
    expect(onValueChange).toHaveBeenCalledWith('', expect.objectContaining({ reason: 'clear' }));
  });

  it('adds up to the max in plain multi-select', () => {
    const p = probe();
    render(multi({ max: 2, defaultValue: ['salt'] }, <p.Probe />));
    act(() => p.actions.commit(p.node('apple')));
    expect(p.state.selectedValues).toEqual(['salt', 'apple']);
  });

  it('keeps a trail column whose parent is unknown', () => {
    const p = probe();
    render(single({ mode: 'columns', path: ['ghost', 'fruit'] }, <p.Probe />));
    expect(p.state.columns.map((column) => column.parent?.value)).toEqual([
      undefined,
      undefined,
      'fruit',
    ]);
  });

  it('does not expand towards a resolved node that no level lists', async () => {
    const p = probe();
    const resolveValue = async () => [leaf('fruit'), leaf('stray-fruit')];
    render(single({ mode: 'tree', resolveValue, defaultValue: 'stray-fruit' }, <p.Probe />));
    await waitFor(() => expect(p.state.index.hidden?.has('stray-fruit')).toBe(true));
    act(() => p.actions.setQuery('stray'));
    expect(p.state.treeRows).toEqual([]);
  });

  it('does not match a resolved node whose level has not loaded', async () => {
    const p = probe();
    const resolveValue = async () => [leaf('lazy'), leaf('stray')];
    render(
      single(
        {
          items: [leaf('lazy', { hasChildren: true })],
          mode: 'tree',
          resolveValue,
          defaultValue: 'stray',
        },
        <p.Probe />,
      ),
    );
    await waitFor(() => expect(p.state.index.parentOf.get('stray')).toBe('lazy'));
    act(() => p.actions.setQuery('stray'));
    expect(p.state.treeRows).toEqual([]);
  });

  it('clears the highlight once for two hits on the level already open', () => {
    const p = probe();
    const onPathChange = vi.fn();
    render(single({ searchScope: 'global', defaultPath: ['fruit'], onPathChange }, <p.Probe />));
    act(() => p.actions.setQuery('fruit'));
    act(() => {
      p.actions.navigate(p.node('fruit'));
      p.actions.navigate(p.node('fruit'));
    });
    expect(p.state.query).toBe('');
    expect(p.state.path).toEqual(['fruit']);
    expect(onPathChange).not.toHaveBeenCalled();
  });

  it('keeps announcing loading when a held level is evicted', async () => {
    const getChildren = () => new Promise<CascaderNode[]>(() => {});
    const p = probe();
    render(single({ items: [leaf('repo', { hasChildren: true })], getChildren }, <p.Probe />));
    act(() => p.actions.navigate(p.node('repo')));
    await act(async () => {});
    act(() => p.actions.invalidateLevel('repo'));
    expect(status()).toHaveTextContent('Loading...');
  });

  it.each([false, true])('takes Base UI clearing the value (multiple: %s)', async (multiple) => {
    const onValueChange = vi.fn();
    const clear = <ComboboxPrimitive.Clear keepMounted>wipe</ComboboxPrimitive.Clear>;
    render(
      multiple
        ? multi({ defaultValue: ['salt'], onValueChange }, clear)
        : single({ defaultValue: 'salt', onValueChange }, clear),
    );
    await userEvent.click(screen.getByText('wipe'));
    if (multiple) expect(onValueChange).toHaveBeenCalledWith([], expect.anything());
    else expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'ignores a clear that changes nothing under cascade (%s)',
    async (cascade) => {
      const onValueChange = vi.fn();
      render(
        multi(
          { cascade, selectable: 'any', onValueChange },
          <ComboboxPrimitive.Clear keepMounted>wipe</ComboboxPrimitive.Clear>,
        ),
      );
      await userEvent.click(screen.getByText('wipe'));
      expect(onValueChange).not.toHaveBeenCalled();
    },
  );

  it('keeps the popup open when a vetoed branch press is inside it', async () => {
    const onOpenChange = vi.fn();
    render(
      <Cascader items={tree()} defaultOpen closeOnSelect={false} onOpenChange={onOpenChange}>
        <CascaderContent>
          <CascaderList>
            <ComboboxPrimitive.Item value={tree().at(2)}>raw leaf</ComboboxPrimitive.Item>
          </CascaderList>
        </CascaderContent>
      </Cascader>,
    );
    await userEvent.click(await screen.findByRole('option', { name: 'raw leaf' }));
    expect(screen.getByRole('option', { name: 'raw leaf' })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('still submits the value of a node with no label', () => {
    const bare = leaf('bare');
    Reflect.deleteProperty(bare, 'label');
    render(
      <Cascader items={[bare]} defaultValue="bare" name="n">
        <CascaderTrigger aria-label="Food" />
      </Cascader>,
    );
    expect(document.querySelector('input[name="n"]')).toHaveValue('bare');
  });

  it('skips the naming check when the trigger drops the ref', () => {
    render(
      <Cascader items={tree()}>
        <CascaderTrigger render={() => <button type="button">own</button>} />
      </Cascader>,
    );
    expect(screen.getByRole('button', { name: 'own' })).toBeInTheDocument();
    expect(warnings()).toEqual([]);
  });

  it('elides the middle of a long chip path', () => {
    render(
      <Cascader multiple items={tree()} defaultValue={['baby-leek']}>
        <CascaderChips>
          <CascaderChip node={leaf('baby-leek')} showPath />
        </CascaderChips>
      </Cascader>,
    );
    expect(screen.getByText('… / leek / baby-leek')).toBeInTheDocument();
  });
});

describe('createCascader', () => {
  interface Meta {
    readonly code: number;
  }
  const items: CascaderNode<Meta>[] = [
    { value: 'one', label: 'One', data: { code: 1 } },
    { value: 'two', label: 'Two', data: { code: 2 } },
  ];
  const typed = createCascader<Meta>();

  it('publishes one cascader to both its own hooks and the shared ones', async () => {
    const onValueChange = vi.fn();
    const Read = () => {
      const { index } = typed.useCascaderActions();
      const { selectedValues } = typed.useCascaderState();
      const { renderLabel } = typed.useCascaderRender();
      const selection = typed.useCascaderSelection();
      const shared = useCascaderState();
      return (
        <p data-testid="read">
          {[
            index.byValue.get('two')?.data?.code,
            selectedValues.join(),
            selection.first?.data?.code,
            renderLabel === undefined,
            shared.selectedValues.join(),
          ].join('|')}
        </p>
      );
    };
    render(
      <typed.Cascader
        inline
        items={items}
        onValueChange={onValueChange}
        renderLabel={(node) => `code ${node.data?.code}`}
      >
        {panel(<Read />)}
      </typed.Cascader>,
    );

    await userEvent.click(option(/code 2/));

    expect(screen.getByTestId('read')).toHaveTextContent('2|two|2|false|two');
    expect(onValueChange).toHaveBeenCalledWith('two', expect.anything());
  });

  it('keeps each family to its own cascader', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const other = createCascader<Meta>();
    const Actions = () => <p>{other.useCascaderActions().mode}</p>;
    const State = () => <p>{other.useCascaderState().query}</p>;

    expect(() => render(<typed.Cascader items={items}>{<Actions />}</typed.Cascader>)).toThrow(
      'useCascaderActions must be used within the Cascader of its createCascader()',
    );
    expect(() => render(single({}, <State />))).toThrow(
      'useCascaderState must be used within the Cascader of its createCascader()',
    );
    expect(renderHook(other.useCascaderRender).result.current).toEqual({});
  });
});
