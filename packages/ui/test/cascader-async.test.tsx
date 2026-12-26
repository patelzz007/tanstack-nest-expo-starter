import {
  useCascaderLoader,
  type UseCascaderLoaderOptions,
} from '@repo/ui/components/cascader/cascader-async';
import {
  buildCascaderIndex,
  CASCADER_ROOT_KEY,
  createCascaderMoreNode,
} from '@repo/ui/components/cascader/cascader-lib';
import type { CascaderLoadResult, CascaderNode } from '@repo/ui/components/cascader/cascader-types';
import { act, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { z } from 'zod';

type Items = CascaderNode[] | CascaderLoadResult;

/** `resolveValue` answers with a chain of nodes, never a page. */
const ChainSchema = z.array(z.looseObject({ value: z.string(), label: z.string() }));

interface Call {
  readonly arg: string | null;
  readonly signal: AbortSignal;
  readonly cursor?: string;
  readonly reason?: string;
  readonly path?: string[];
  resolve: (value: Items) => void;
  reject: (error: Error) => void;
}

/** A loader whose answers the test hands out, so every ordering is deterministic. */
const deferred = () => {
  const calls: Call[] = [];
  const open = (entry: Omit<Call, 'resolve' | 'reject'>) =>
    new Promise<Items>((resolve, reject) => {
      calls.push({ ...entry, resolve, reject });
    });
  const call = (index: number): Call => {
    const found = calls.at(index);
    if (!found) throw new Error(`no request ${index}`);
    return found;
  };
  return {
    calls,
    call,
    getChildren: (
      node: CascaderNode | null,
      context: { signal: AbortSignal; cursor?: string; reason?: string },
    ) => open({ arg: node?.value ?? null, ...context }),
    onSearch: (query: string, context: { signal: AbortSignal; path: string[] }) =>
      open({ arg: query, ...context }),
    resolveValue: (value: string, context: { signal: AbortSignal; reason?: string }) =>
      new Promise<CascaderNode[]>((resolve, reject) => {
        calls.push({
          arg: value,
          ...context,
          resolve: (chain) => resolve(ChainSchema.parse(chain)),
          reject,
        });
      }),
  };
};

const leaf = (value: string, extra: Partial<CascaderNode> = {}): CascaderNode => ({
  value,
  label: value,
  ...extra,
});
const base = buildCascaderIndex([
  leaf('branch', { hasChildren: true }),
  leaf('full', { children: [leaf('f1')] }),
]);
const defaults: UseCascaderLoaderOptions = {
  base,
  enabled: true,
  query: '',
  levels: [],
  path: [],
  values: [],
};

const setup = (initial: Partial<UseCascaderLoaderOptions>, strict = false) =>
  renderHook(
    (props: Partial<UseCascaderLoaderOptions>) => useCascaderLoader({ ...defaults, ...props }),
    {
      initialProps: initial,
      ...(strict ? { wrapper: StrictMode } : null),
    },
  );

const flush = () => act(async () => {});
const settle = async (work: () => void) => {
  await act(async () => work());
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const advance = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

describe('cascader loader without callbacks', () => {
  it('stays inert', async () => {
    const { result } = setup({ levels: [CASCADER_ROOT_KEY], values: ['x'], query: 'a' });
    await flush();
    act(() => {
      result.current.ensureLevel('branch', 'level');
      result.current.loadMore('branch');
      result.current.retryLevel('branch');
      result.current.retrySearch();
      result.current.prefetchNode(leaf('branch', { hasChildren: true }));
      result.current.invalidateLevel(null);
    });
    expect(result.current.active).toBe(false);
    expect(result.current.states.size).toBe(0);
    expect(result.current.searchResults).toBeNull();
    expect(result.current.searchState).toBeNull();
  });
});

describe('cascader loader levels', () => {
  it('loads the levels on screen that items do not fill, root as null', async () => {
    const server = deferred();
    const { result } = setup({
      getChildren: server.getChildren,
      levels: [CASCADER_ROOT_KEY, 'full', 'branch', 'deep-link'],
      base: buildCascaderIndex([
        leaf('branch', { hasChildren: true }),
        leaf('full', { children: [leaf('f1')] }),
      ]),
    });
    await flush();
    expect(server.calls.map((c) => c.arg)).toEqual(['branch', 'deep-link']);
    expect(result.current.states.get('branch')?.loading).toBe(true);

    await settle(() =>
      server.call(0).resolve([leaf('b1', { children: [leaf('b11')] }), leaf('b1')]),
    );
    await settle(() => server.call(1).resolve([]));
    expect(result.current.store.pages.get('branch')?.map((n) => n.value)).toEqual(['b1']);
    expect(result.current.states.get('branch')).toMatchObject({ loading: false, hasMore: false });
    act(() => result.current.ensureLevel('branch', 'level'));
    await flush();
    expect(server.calls).toHaveLength(2);
  });

  it('asks for the root with a null node', async () => {
    const server = deferred();
    setup({
      getChildren: server.getChildren,
      levels: [CASCADER_ROOT_KEY],
      base: buildCascaderIndex([]),
    });
    await flush();
    expect(server.call(0)).toMatchObject({ arg: null, reason: 'level' });
  });

  it('pages with the cursor, once per page, and stops at the end', async () => {
    const server = deferred();
    const { result } = setup({ getChildren: server.getChildren, levels: ['branch'] });
    await flush();
    act(() => result.current.loadMore('branch'));
    expect(server.calls).toHaveLength(1);

    await settle(() => server.call(0).resolve({ items: [leaf('a')], nextCursor: '2' }));
    expect(result.current.states.get('branch')).toMatchObject({ hasMore: true, cursor: '2' });

    act(() => {
      result.current.loadMore('branch');
      result.current.loadMore('branch');
    });
    await flush();
    expect(server.calls).toHaveLength(2);
    expect(server.call(1)).toMatchObject({ cursor: '2', reason: 'more' });

    await settle(() => server.call(1).resolve({ items: [], hasMore: true, nextCursor: '2' }));
    act(() => result.current.loadMore('branch'));
    await flush();
    expect(server.calls).toHaveLength(2);
  });

  it('pages without a cursor and ignores a finished level', async () => {
    const server = deferred();
    const { result } = setup({ getChildren: server.getChildren, levels: ['branch'] });
    await flush();
    await settle(() => server.call(0).resolve({ items: [leaf('a')], hasMore: true }));
    act(() => result.current.loadMore('branch'));
    await flush();
    await settle(() => server.call(1).resolve({ items: [leaf('b')] }));
    act(() => result.current.loadMore('branch'));
    await flush();
    expect(server.calls).toHaveLength(2);
    expect(result.current.store.pages.get('branch')?.map((n) => n.value)).toEqual(['a', 'b']);
  });

  it('reports a failure and retries the same page', async () => {
    const server = deferred();
    const onLoadError = vi.fn();
    const { result } = setup({ getChildren: server.getChildren, onLoadError, levels: ['branch'] });
    await flush();
    act(() => result.current.retryLevel('branch'));
    await settle(() => server.call(0).reject(new Error('boom')));
    expect(result.current.states.get('branch')?.error).toBe(true);
    expect(onLoadError).toHaveBeenLastCalledWith(expect.any(Error), {
      parent: 'branch',
      reason: 'level',
    });

    act(() => result.current.retryLevel('branch'));
    await flush();
    expect(server.call(1)).toMatchObject({ reason: 'retry', cursor: undefined });
    await settle(() => server.call(1).resolve({ items: [leaf('a')], nextCursor: 'n' }));

    act(() => result.current.loadMore('branch'));
    await flush();
    await settle(() => server.call(2).reject(new Error('page')));
    act(() => result.current.retryLevel('branch'));
    await flush();
    expect(server.call(3)).toMatchObject({ reason: 'retry', cursor: 'n' });
  });

  it('turns a synchronous throw into an error, and reports the root as null', async () => {
    const onLoadError = vi.fn();
    const getChildren = (): CascaderNode[] => {
      throw new Error('sync');
    };
    const { result } = setup({
      getChildren,
      onLoadError,
      levels: [CASCADER_ROOT_KEY],
      base: buildCascaderIndex([]),
    });
    await flush();
    expect(result.current.states.get(CASCADER_ROOT_KEY)?.error).toBe(true);
    expect(onLoadError).toHaveBeenCalledWith(expect.any(Error), { parent: null, reason: 'level' });
  });

  it('evicts one level, dropping the answer already on the way', async () => {
    const server = deferred();
    const { result } = setup({ getChildren: server.getChildren });
    act(() => result.current.ensureLevel('branch', 'level'));
    await flush();
    act(() => result.current.invalidateLevel('branch'));
    expect(server.call(0).signal.aborted).toBe(true);
    expect(result.current.states.has('branch')).toBe(false);
    await settle(() => server.call(0).resolve([leaf('late')]));
    expect(result.current.store.pages.size).toBe(0);
    const before = result.current.store;
    act(() => result.current.invalidateLevel(null));
    expect(result.current.store).toBe(before);
  });

  it('ignores a rejection from a request that was replaced', async () => {
    const server = deferred();
    const onLoadError = vi.fn();
    const { result } = setup({ getChildren: server.getChildren, onLoadError });
    act(() => result.current.ensureLevel('branch', 'level'));
    await flush();
    act(() => result.current.invalidateLevel('branch'));
    await settle(() => server.call(0).reject(new Error('late')));
    expect(onLoadError).not.toHaveBeenCalled();
  });

  it('aborts when the panel closes, keeping only what already loaded', async () => {
    const server = deferred();
    const { result, rerender } = setup({ getChildren: server.getChildren });
    const props = { getChildren: server.getChildren };
    act(() => result.current.ensureLevel('branch', 'level'));
    await flush();
    await settle(() => server.call(0).resolve({ items: [leaf('a')], nextCursor: 'n' }));
    act(() => result.current.ensureLevel('idle', 'level'));
    await flush();
    await settle(() => server.call(1).resolve([]));
    act(() => {
      result.current.loadMore('branch');
      result.current.ensureLevel('other', 'level');
    });
    await flush();

    rerender({ ...props, enabled: false });
    expect(server.call(2).signal.aborted).toBe(true);
    expect(server.call(3).signal.aborted).toBe(true);
    expect(result.current.states.get('idle')?.loading).toBe(false);
    expect(result.current.states.get('branch')?.loading).toBe(false);
    expect(result.current.states.has('other')).toBe(false);
    rerender({ ...props, enabled: true });
    rerender({ ...props, enabled: false });
    expect(result.current.states.get('branch')?.loading).toBe(false);
  });

  it('drops every page when loadKey changes, and names a page-loaded node again', async () => {
    const server = deferred();
    const onLoadError = vi.fn();
    const props = {
      getChildren: server.getChildren,
      onSearch: server.onSearch,
      prefetch: true,
      onLoadError,
    };
    const { result, rerender } = setup({ ...props, loadKey: 'a' });
    rerender({ ...props, loadKey: 'a' });
    act(() => {
      result.current.ensureLevel('branch', 'level');
      result.current.prefetchNode(leaf('branch', { hasChildren: true }));
    });
    await flush();
    rerender({ ...props, loadKey: 'b' });
    expect(server.call(0).signal.aborted).toBe(true);
    expect(result.current.states.size).toBe(0);
    await settle(() => server.call(0).resolve([leaf('old')]));
    expect(result.current.store.pages.size).toBe(0);
    await advance(500);
    expect(server.calls).toHaveLength(1);
    rerender({ ...props, loadKey: 'c' });
    expect(result.current.states.size).toBe(0);
  });

  it('hands a loaded node, or its value alone, to the loader for a deeper level', async () => {
    const server = deferred();
    const seen: (CascaderNode | null)[] = [];
    const getChildren = (node: CascaderNode | null, context: { signal: AbortSignal }) => {
      seen.push(node);
      return server.getChildren(node, context);
    };
    const { result } = setup({ getChildren });
    act(() => result.current.ensureLevel('branch', 'level'));
    await flush();
    await settle(() => server.call(0).resolve([leaf('kid', { label: 'Kid', hasChildren: true })]));
    act(() => {
      result.current.ensureLevel('kid', 'level');
      result.current.ensureLevel('stranger', 'level');
    });
    await flush();
    expect(seen.slice(1).map((n) => n?.label)).toEqual(['Kid', 'stranger']);
  });
});

describe('cascader loader prefetch', () => {
  it('fetches a highlighted branch after a pause, keeping only the last one', async () => {
    const server = deferred();
    const props = { getChildren: server.getChildren, prefetch: true };
    const { result, unmount } = setup(props);
    act(() => {
      result.current.prefetchNode(null);
      result.current.prefetchNode(createCascaderMoreNode('branch'));
      result.current.prefetchNode(leaf('plain'));
      result.current.prefetchNode(leaf('one', { hasChildren: true }));
      result.current.prefetchNode(leaf('two', { hasChildren: true }));
    });
    await advance(200);
    expect(server.calls.map((c) => [c.arg, c.reason])).toEqual([['two', 'prefetch']]);
    act(() => result.current.prefetchNode(leaf('two', { hasChildren: true })));
    await advance(200);
    expect(server.calls).toHaveLength(1);

    act(() => result.current.prefetchNode(leaf('three', { hasChildren: true })));
    unmount();
    await advance(200);
    expect(server.calls).toHaveLength(1);
    expect(server.call(0).signal.aborted).toBe(true);
  });

  it('forgets a pending prefetch when the panel closes', async () => {
    const server = deferred();
    const props = { getChildren: server.getChildren, prefetch: true };
    const { result, rerender } = setup(props);
    act(() => {
      result.current.ensureLevel('branch', 'level');
      result.current.prefetchNode(leaf('two', { hasChildren: true }));
    });
    rerender({ ...props, enabled: false });
    await advance(200);
    expect(server.calls.map((c) => c.arg)).not.toContain('two');
  });
});

describe('cascader loader search', () => {
  it('debounces, reports hits as detached and clears with the query', async () => {
    const server = deferred();
    const props = { onSearch: server.onSearch, searchDebounce: 100, path: ['p'] };
    const { result, rerender } = setup(props);
    act(() => result.current.retrySearch());
    expect(server.calls).toHaveLength(0);

    rerender({ ...props, query: 'al' });
    expect(result.current.searchResults).toEqual([]);
    expect(result.current.searchState).toMatchObject({ loading: true, error: false });
    await advance(100);
    expect(server.call(0)).toMatchObject({ arg: 'al', path: ['p'] });

    const hit = leaf('alpha');
    await settle(() => server.call(0).resolve([hit]));
    expect(result.current.searchResults).toEqual([hit]);
    expect(result.current.searchState).toMatchObject({ loading: false });
    expect(result.current.store.detached.get('alpha')).toBe(hit);

    act(() => result.current.retrySearch());
    await flush();
    const store = result.current.store;
    await settle(() => server.call(1).resolve({ items: [hit] }));
    expect(result.current.store).toBe(store);

    rerender({ ...props, query: '' });
    expect(result.current.searchResults).toBeNull();
  });

  it('keeps the last hits under an error, and ignores replaced requests', async () => {
    const server = deferred();
    const onLoadError = vi.fn();
    const props = { onSearch: server.onSearch, searchDebounce: 10, onLoadError };
    const { result, rerender } = setup({ ...props, query: 'a' });
    await advance(10);
    await settle(() => server.call(0).reject(new Error('first')));
    expect(result.current.searchState).toMatchObject({ error: true });
    expect(onLoadError).toHaveBeenCalledWith(expect.any(Error), { parent: null, reason: 'search' });

    rerender({ ...props, query: 'ab' });
    await advance(10);
    await settle(() => server.call(1).resolve([leaf('abc')]));
    act(() => result.current.retrySearch());
    act(() => result.current.retrySearch());
    await flush();
    expect(server.call(2).signal.aborted).toBe(true);
    await settle(() => server.call(2).reject(new Error('stale')));
    await settle(() => server.call(3).reject(new Error('live')));
    expect(result.current.searchResults?.map((n) => n.value)).toEqual(['abc']);
    expect(onLoadError).toHaveBeenCalledTimes(2);
  });

  it('drops an answer that arrives after the query changed', async () => {
    const server = deferred();
    const props = { onSearch: server.onSearch, searchDebounce: 10 };
    const { result, rerender } = setup({ ...props, query: 'a' });
    await advance(10);
    rerender({ ...props, query: 'b' });
    await settle(() => server.call(0).resolve([leaf('a1')]));
    expect(result.current.searchResults).toEqual([]);
    await advance(10);
    rerender({ ...props, query: 'b', enabled: false });
    expect(server.call(1).signal.aborted).toBe(true);
  });

  it('fails a first search with no earlier hits', async () => {
    const server = deferred();
    const { result } = setup({ onSearch: server.onSearch, searchDebounce: 1, query: 'z' });
    await advance(1);
    act(() => result.current.retrySearch());
    await flush();
    await settle(() => server.call(1).reject(new Error('x')));
    expect(result.current.searchResults).toEqual([]);
  });
});

describe('cascader loader resolve', () => {
  it('resolves unknown values once into detached chains', async () => {
    const server = deferred();
    const props = { resolveValue: server.resolveValue, values: ['', 'full', 'x'], enabled: false };
    const { result, rerender } = setup(props);
    await flush();
    expect(server.calls.map((c) => c.arg)).toEqual(['x']);
    await settle(() => server.call(0).resolve([leaf('root'), leaf('x')]));
    expect([...result.current.store.links]).toEqual([
      ['root', CASCADER_ROOT_KEY],
      ['x', 'root'],
    ]);
    rerender({ ...props, values: ['x', 'root', 'y'] });
    await flush();
    expect(server.calls.map((c) => c.arg)).toEqual(['x', 'y']);
    const store = result.current.store;
    await settle(() => server.call(1).resolve([]));
    expect(result.current.store).toBe(store);
  });

  it('asks again on the next open after a failure', async () => {
    const server = deferred();
    const onLoadError = vi.fn();
    const props = { resolveValue: server.resolveValue, values: ['x'], enabled: false, onLoadError };
    const { rerender } = setup(props);
    await flush();
    await settle(() => server.call(0).reject(new Error('no')));
    expect(onLoadError).toHaveBeenCalledWith(expect.any(Error), {
      parent: null,
      reason: 'resolve',
    });
    rerender({ ...props, values: ['x'] });
    expect(server.calls).toHaveLength(1);
    rerender({ ...props, enabled: true });
    await flush();
    expect(server.calls).toHaveLength(2);
  });

  it('discards answers from before a reset or an unmount', async () => {
    const server = deferred();
    const onLoadError = vi.fn();
    const props = { resolveValue: server.resolveValue, values: ['x', 'y'], onLoadError };
    const { result, rerender, unmount } = setup({ ...props, loadKey: 1 });
    await flush();
    rerender({ ...props, loadKey: 2 });
    await flush();
    expect(server.calls).toHaveLength(4);
    await settle(() => server.call(0).resolve([leaf('x')]));
    await settle(() => server.call(1).reject(new Error('old')));
    expect(result.current.store.detached.size).toBe(0);
    unmount();
    await settle(() => server.call(2).resolve([leaf('x')]));
    await settle(() => server.call(3).reject(new Error('gone')));
    expect(onLoadError).not.toHaveBeenCalled();
  });

  it('still resolves under StrictMode remounting', async () => {
    const server = deferred();
    const { result } = setup({ resolveValue: server.resolveValue, values: ['x'] }, true);
    await flush();
    await settle(() => server.call(-1).resolve([leaf('x')]));
    expect(result.current.store.detached.has('x')).toBe(true);
  });
});

describe('cascader loader corner orderings', () => {
  it('keeps the store when a second request starts while the level already reads as loading', async () => {
    const server = deferred();
    const { result } = setup({ getChildren: server.getChildren, levels: ['branch'] });
    await flush();
    await settle(() => server.call(0).resolve({ items: [], hasMore: true }));
    act(() => result.current.loadMore('branch'));
    await flush();
    await settle(() => server.call(1).reject(new Error('page')));

    // Both callbacks still see the errored state: nothing rendered in between.
    act(() => {
      result.current.retryLevel('branch');
      result.current.loadMore('branch');
    });
    await flush();
    expect(result.current.states.get('branch')).toMatchObject({ loading: true, error: false });
  });

  it('asks once when the same level is requested twice before a render', async () => {
    const server = deferred();
    const { result } = setup({ getChildren: server.getChildren });
    act(() => {
      result.current.ensureLevel('branch', 'level');
      result.current.ensureLevel('branch', 'level');
    });
    await flush();
    expect(server.calls).toHaveLength(1);
  });

  it('leaves a resolve running when the panel closes', async () => {
    const server = deferred();
    const props = { resolveValue: server.resolveValue, values: ['x'] };
    const { rerender } = setup(props);
    await flush();
    rerender({ ...props, enabled: false });
    expect(server.call(0).signal.aborted).toBe(false);
  });

  it('records a failed search retried while the panel is closed', async () => {
    const server = deferred();
    const onLoadError = vi.fn();
    const { result } = setup({
      onSearch: server.onSearch,
      onLoadError,
      query: 'q',
      enabled: false,
    });
    act(() => result.current.retrySearch());
    await flush();
    await settle(() => server.call(0).reject(new Error('closed')));
    expect(onLoadError).toHaveBeenCalledOnce();
  });

  it('retries nothing when there is a query but no server search', async () => {
    const { result } = setup({ query: 'q' });
    act(() => result.current.retrySearch());
    await flush();
    expect(result.current.searchState).toBeNull();
  });
});
