import {
  CASCADER_LABELS,
  resolveCascaderLabels,
  resolveCascaderSearchLabel,
} from '@repo/ui/components/cascader/cascader-i18n';
import {
  applyCascadeSelection,
  buildCascaderIndex,
  CASCADER_ROOT_KEY,
  cascaderCssLength,
  collapseCascaderPath,
  collectCascaderSubtree,
  createCascaderMoreNode,
  filterCascaderLevel,
  findCascaderDataIssues,
  flattenCascaderTree,
  focusCascaderHome,
  getCascaderCheckedValues,
  getCascaderChildren,
  getCascaderCount,
  getCascaderFooterStops,
  getCascaderIndeterminateFrom,
  getCascaderListedValues,
  getCascaderMoreParent,
  getCascaderPath,
  getCascaderTabTarget,
  isCascaderBranch,
  isCascaderDisabled,
  isCascaderRtl,
  isCascaderSelectable,
  matchesCascaderQuery,
  mergeCascaderIndex,
  resetCascaderWarnings,
  searchCascaderDeep,
  warnCascaderOnce,
  withCascaderMoreRow,
} from '@repo/ui/components/cascader/cascader-lib';
import type { CascaderNode } from '@repo/ui/components/cascader/cascader-types';

const leaf = (value: string, extra: Partial<CascaderNode> = {}): CascaderNode => ({
  value,
  label: value,
  ...extra,
});
const values = (nodes: readonly CascaderNode[]) => nodes.map((node) => node.value);

/** A sparse array: the hole a consumer's bad data leaves behind, with a repeat. */
const holey = (): CascaderNode[] => {
  const nodes: CascaderNode[] = [];
  nodes.length = 1;
  nodes.push(leaf('a'));
  nodes.push(leaf('a', { label: 'Again' }));
  return nodes;
};

const html = (markup: string): HTMLElement => {
  document.body.innerHTML = markup;
  const root = document.body.firstElementChild;
  if (!(root instanceof HTMLElement)) throw new Error('no root element');
  return root;
};
const byId = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
};

afterEach(() => {
  document.body.innerHTML = '';
  resetCascaderWarnings();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('cascader lengths and labels', () => {
  it('treats numbers as pixels and strings as CSS', () => {
    expect(cascaderCssLength(12)).toBe('12px');
    expect(cascaderCssLength('3rem')).toBe('3rem');
  });

  it('merges label overrides and resolves either placeholder form', () => {
    expect(resolveCascaderLabels()).toBe(CASCADER_LABELS);
    expect(resolveCascaderLabels({ back: 'Up' })).toMatchObject({ back: 'Up', retry: 'Retry' });
    expect(resolveCascaderSearchLabel(CASCADER_LABELS, 'Person')).toBe('Search Person...');
    expect(resolveCascaderSearchLabel(CASCADER_LABELS)).toBe('Search...');
    expect(resolveCascaderSearchLabel(resolveCascaderLabels({ search: 'Find' }), 'x')).toBe('Find');
  });

  it('words every built-in message', () => {
    const l = CASCADER_LABELS;
    expect(l.selectedCount(2)).toBe('2 selected');
    expect(l.removeChip('A')).toBe('Remove A');
    expect([l.itemCount(1), l.itemCount(2)]).toEqual(['1 item', '2 items']);
    expect([l.resultsAnnouncement(1), l.resultsAnnouncement(3)]).toEqual(['1 result', '3 results']);
    expect(l.keyboardHint('tree', 'ltr')).toContain('Right Arrow key to expand');
    expect(l.keyboardHint('columns', 'rtl')).toContain('Left Arrow key to open the next column');
    expect(l.keyboardHint('drill', 'ltr')).toContain('open a branch');
    expect(l.rootAnnouncement(2)).toBe('Top level, 2 items');
    expect(l.expandedAnnouncement('A', 1)).toBe('A expanded, 1 item');
    expect(l.collapsedAnnouncement('A')).toBe('A collapsed');
    expect(l.levelAnnouncement('A', 2, 3)).toBe('A, level 2, 3 items');
    expect(l.maxReachedAnnouncement(3)).toBe('Selection limit of 3 reached');
    expect(l.cascadeAnnouncement('A', 2, true)).toBe('A selected, 2 items followed');
    expect(l.cascadeAnnouncement('A', 2, false)).toBe('A deselected, 2 items followed');
  });
});

describe('cascader focus helpers', () => {
  const panel = () =>
    html(`<div data-slot="cascader-panel">
      <button id="a">a</button>
      <div id="port" data-slot="scroll-area-viewport" tabindex="0"><button tabindex="-1" id="row">row</button></div>
      <span id="middle"></span>
      <div hidden><button id="hidden">h</button></div>
      <button id="b">b</button>
      <div data-slot="cascader-footer"><button id="f">f</button></div>
    </div>`);

  it('finds the footer stops from the panel or the footer itself', () => {
    const root = panel();
    expect(getCascaderFooterStops(root).map((el) => el.id)).toEqual(['f']);
    const footer = byId('f').parentElement ?? root;
    expect(getCascaderFooterStops(footer).map((el) => el.id)).toEqual(['f']);
    expect(getCascaderFooterStops(byId('a'))).toEqual([]);
  });

  it('walks to the neighbouring stop, or the nearest one from off the list', () => {
    const root = panel();
    expect(getCascaderTabTarget(root, byId('a'), false)?.id).toBe('b');
    expect(getCascaderTabTarget(root, byId('b'), true)?.id).toBe('a');
    expect(getCascaderTabTarget(root, byId('a'), true)).toBeNull();
    expect(getCascaderTabTarget(root, byId('f'), false)).toBeNull();
    expect(getCascaderTabTarget(root, byId('middle'), false)?.id).toBe('b');
    expect(getCascaderTabTarget(root, byId('middle'), true)?.id).toBe('a');
    expect(getCascaderTabTarget(root, null, false)).toBeNull();
  });

  it('lets focus leave when nothing is on that side or there are no stops', () => {
    const root = html(
      '<div><span id="start"></span><button>x</button><span id="end"></span></div>',
    );
    expect(getCascaderTabTarget(root, byId('start'), true)).toBeNull();
    expect(getCascaderTabTarget(root, byId('end'), false)).toBeNull();
    expect(getCascaderTabTarget(html('<div><span></span></div>'), document.body, false)).toBeNull();
  });

  it('hands focus to the search field, the popup, or the inline panel', () => {
    html(
      '<div data-slot="cascader-panel"><input data-slot="cascader-input" id="in"/><button id="from">r</button></div>',
    );
    focusCascaderHome(byId('from'));
    expect(byId('in')).toHaveFocus();

    html(
      '<div data-slot="cascader-content" tabindex="-1" id="popup"><button id="from">r</button></div>',
    );
    focusCascaderHome(byId('from'));
    expect(byId('popup')).toHaveFocus();

    html('<div data-slot="cascader-panel" id="panel"><button id="from">r</button></div>');
    focusCascaderHome(byId('from'));
    expect(byId('panel')).toHaveFocus();
    expect(byId('panel')).toHaveAttribute('tabindex', '-1');

    html('<button id="from">r</button>');
    byId('from').focus();
    focusCascaderHome(byId('from'));
    expect(byId('from')).toHaveFocus();
  });

  it('reads the direction from the provider, a dir attribute, then the styles', () => {
    html(
      '<div><div dir="RTL"><i id="r"></i></div><div dir="ltr"><i id="l"></i></div><i id="s" style="direction: rtl"></i><i id="n"></i></div>',
    );
    expect(isCascaderRtl(byId('l'), 'rtl')).toBe(true);
    expect(isCascaderRtl(byId('r'), 'ltr')).toBe(true);
    expect(isCascaderRtl(byId('l'), 'ltr')).toBe(false);
    expect(isCascaderRtl(byId('s'), 'ltr')).toBe(true);
    expect(isCascaderRtl(byId('n'), 'ltr')).toBe(false);
  });
});

describe('cascader index', () => {
  it('skips holes and duplicates in both input shapes, warning once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(values(buildCascaderIndex(holey()).all)).toEqual(['a']);
    expect(values(buildCascaderIndex(holey(), () => undefined).all)).toEqual(['a']);
    expect(warn).toHaveBeenCalledTimes(1);

    vi.stubEnv('NODE_ENV', 'production');
    resetCascaderWarnings();
    expect(values(buildCascaderIndex(holey()).all)).toEqual(['a']);
    expect(values(buildCascaderIndex(holey(), () => null).all)).toEqual(['a']);
    warnCascaderOnce('quiet', 'never shown');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('accepts no items at all', () => {
    expect(buildCascaderIndex(undefined).all).toEqual([]);
    expect(buildCascaderIndex(undefined, () => null).all).toEqual([]);
  });

  it('roots unknown parents and survives a cycle', () => {
    const parents = new Map([
      ['a', 'b'],
      ['b', 'a'],
      ['c', 'nobody'],
    ]);
    const index = buildCascaderIndex([leaf('a'), leaf('b'), leaf('c')], (node) =>
      parents.get(node.value),
    );
    expect(values(index.roots)).toEqual(['c']);
    expect(index.depthOf.get('a')).toBe(1);
    expect(values(getCascaderPath(index, 'a'))).toEqual(['b', 'a']);
    expect(isCascaderDisabled(index, leaf('a'))).toBe(false);
    expect(getCascaderPath(index, null)).toEqual([]);
    expect(getCascaderPath(index, 'ghost')).toEqual([]);
    expect(collectCascaderSubtree(index, 'ghost')).toEqual([]);
    expect(values(collectCascaderSubtree(index, 'a'))).toEqual(['a', 'b']);
    expect(applyCascadeSelection(index, [], 'a', true).toSorted()).toEqual(['a', 'b']);
    expect(getCascaderCheckedValues(index, ['a'], 'all')).toEqual(['a']);
    expect(applyCascadeSelection(index, ['x'], 'x', false)).toEqual([]);
    expect(applyCascadeSelection(index, [], 'x', true)).toEqual(['x']);
  });

  it('answers children, branches, counts and disabled state', () => {
    const index = buildCascaderIndex([
      leaf('p', { disabled: true, children: [leaf('c', { children: [leaf('g')] })] }),
      leaf('lazy', { hasChildren: true }),
      leaf('n', { count: 7 }),
    ]);
    expect(values(getCascaderChildren(index))).toEqual(['p', 'lazy', 'n']);
    expect(getCascaderChildren(index, 'g')).toEqual([]);
    expect(isCascaderBranch(index, leaf('lazy', { hasChildren: true }))).toBe(true);
    expect(getCascaderCount(index, leaf('n', { count: 7 }))).toBe(7);
    expect(getCascaderCount(index, leaf('g'))).toBe(0);
    expect(isCascaderDisabled(index, leaf('g'))).toBe(true);
    expect(isCascaderDisabled(index, leaf('p'))).toBe(true);
    expect(isCascaderSelectable(index, createCascaderMoreNode('p'), 'any')).toBe(false);
    expect(isCascaderSelectable(index, leaf('n'), (node) => node.value === 'n')).toBe(true);
    expect(getCascaderMoreParent(leaf('n'))).toBeNull();
  });

  it('matches labels and keywords, tolerating a missing label', () => {
    const unlabeled = leaf('u');
    Reflect.deleteProperty(unlabeled, 'label');
    expect(matchesCascaderQuery(unlabeled, 'u')).toBe(false);
    expect(matchesCascaderQuery(unlabeled, '')).toBe(true);
    expect(matchesCascaderQuery(leaf('z', { keywords: ['q'] }), 'no')).toBe(false);
    const level = [leaf('ab'), leaf('cd')];
    expect(filterCascaderLevel(level, '  ')).toBe(level);
    expect(values(filterCascaderLevel(level, 'C'))).toEqual(['cd']);
  });

  it('limits a deep search and remembers ancestry between hits', () => {
    const index = buildCascaderIndex([
      leaf('root', { children: [leaf('mid', { children: [leaf('x1'), leaf('x2')] })] }),
      leaf('other', { children: [leaf('o', { children: [leaf('x3'), leaf('x4')] })] }),
    ]);
    expect(searchCascaderDeep(index, ' ')).toEqual([]);
    expect(values(searchCascaderDeep(index, 'x', { within: 'root' }))).toEqual(['x1', 'x2']);
    expect(values(searchCascaderDeep(index, 'x', { limit: 1 }))).toEqual(['x1']);
  });

  it('collapses only when the path is too long', () => {
    const path = [leaf('a'), leaf('b'), leaf('c')];
    expect(collapseCascaderPath(path, { collapse: 'none', maxSegments: 1 })).toHaveLength(3);
    expect(collapseCascaderPath(path, { maxSegments: 0 })).toHaveLength(3);
    expect(collapseCascaderPath(path, { maxSegments: 1 }).map((s) => s.type)).toEqual([
      'node',
      'ellipsis',
    ]);
  });
});

describe('cascader merge', () => {
  const base = buildCascaderIndex([
    leaf('root', { hasChildren: true }),
    leaf('done', { children: [leaf('d1')] }),
  ]);

  it('appends pages with their nested children and ignores repeats', () => {
    const merged = mergeCascaderIndex(
      base,
      new Map([
        ['root', [leaf('r1', { children: [leaf('r11')] }), leaf('d1')]],
        ['orphan', [leaf('lost')]],
        [CASCADER_ROOT_KEY, [leaf('r2')]],
      ]),
    );
    expect(values(merged.roots)).toEqual(['root', 'done', 'r2']);
    expect(values(merged.all)).toEqual(['root', 'r1', 'r11', 'done', 'd1', 'r2', 'lost']);
    expect(merged.depthOf.get('r11')).toBe(2);
    expect(merged.parentOf.get('r2')).toBeNull();
    expect(values(getCascaderChildren(merged, 'root'))).toEqual(['r1']);
    expect([...getCascaderListedValues(merged)]).not.toContain('lost');
    expect(getCascaderListedValues(merged)).toBe(getCascaderListedValues(merged));
  });

  it('places resolved chain nodes as pinned, hidden or merely searchable', () => {
    const detached = new Map([
      ['top', leaf('top')],
      ['chain', leaf('chain')],
      ['deep', leaf('deep')],
      ['gone', leaf('gone')],
      ['later', leaf('later', { hasChildren: true })],
      ['hit', leaf('hit')],
      ['root', leaf('root')],
    ]);
    const links = new Map([
      ['top', CASCADER_ROOT_KEY],
      ['root', CASCADER_ROOT_KEY],
      ['chain', 'root'],
      ['deep', 'chain'],
      ['later', 'root'],
      ['gone', 'done'],
      ['missing', 'root'],
    ]);
    const copies = new WeakMap<CascaderNode, CascaderNode>();
    const paging = new Set(['root']);
    const first = mergeCascaderIndex(base, new Map(), detached, links, paging, copies);
    const second = mergeCascaderIndex(base, new Map(), detached, links, paging, copies);

    expect([...(first.pinned ?? [])]).toEqual(['chain', 'later']);
    expect([...(first.hidden ?? [])]).toEqual(['top', 'gone']);
    expect(first.byValue.get('chain')?.hasChildren).toBe(true);
    expect(second.byValue.get('chain')).toBe(first.byValue.get('chain'));
    expect(first.byValue.get('later')).toBe(detached.get('later'));
    expect(values(first.all)).toContain('deep');
    expect(values(first.all)).not.toContain('gone');
    expect(values(first.all)).not.toContain('top');
    expect(first.byValue.has('hit')).toBe(true);
    expect(values(first.all)).not.toContain('hit');
    expect(values(collectCascaderSubtree(first, 'done'))).toEqual(['done', 'd1']);
    expect(getCascaderCheckedValues(first, ['done', 'gone'], 'child')).toEqual(['done', 'gone']);
    expect(
      values(withCascaderMoreRow(getCascaderChildren(first, 'root'), leaf('more'), first.pinned)),
    ).toEqual(['more', 'chain', 'later']);
    expect(values(withCascaderMoreRow([leaf('a')], leaf('more'), first.pinned))).toEqual([
      'a',
      'more',
    ]);
  });

  it('survives a chain that loops back on itself', () => {
    const detached = new Map([
      ['a', leaf('a')],
      ['b', leaf('b')],
    ]);
    const links = new Map([
      ['a', 'b'],
      ['b', 'a'],
    ]);
    const merged = mergeCascaderIndex(base, new Map([['a', [leaf('b')]]]), detached, links);
    expect(merged.depthOf.get('a')).toBe(1);
    const looped = mergeCascaderIndex(
      base,
      new Map([[CASCADER_ROOT_KEY, [leaf('s', { children: [leaf('s')] })]]]),
    );
    expect(values(looped.all)).toContain('s');
  });

  it('flattens tree rows with a paging row per flagged level', () => {
    const index = buildCascaderIndex([leaf('p', { children: [leaf('c')] })]);
    const rows = flattenCascaderTree(index, new Set(['p']), new Set([CASCADER_ROOT_KEY, 'p']));
    expect(rows.map((row) => getCascaderMoreParent(row.node) ?? row.node.value)).toEqual([
      'p',
      'c',
      'p',
      CASCADER_ROOT_KEY,
    ]);
    expect(rows.map((row) => row.setSize)).toEqual([2, 2, 2, 2]);
  });

  it('copes with a repeated node value in a hand-built index', () => {
    const index = buildCascaderIndex([leaf('a', { children: [leaf('b')] })]);
    index.childrenOf.set('b', [leaf('a')]);
    expect([...getCascaderListedValues(index)]).toEqual(['a', 'b']);
  });
});

describe('cascader data issues', () => {
  it('finds duplicates and cycles, skipping holes', () => {
    expect(findCascaderDataIssues(undefined)).toEqual({ duplicates: [], cycles: [] });
    expect(findCascaderDataIssues(holey())).toEqual({ duplicates: ['a'], cycles: [] });
    expect(
      findCascaderDataIssues([leaf('p', { children: [leaf('p')] }), leaf('q')], (node) =>
        node.value === 'q' ? 'nobody' : null,
      ),
    ).toEqual({ duplicates: ['p'], cycles: [] });
  });
});

describe('cascader edge shapes', () => {
  it('keeps a chain node that already declares children', () => {
    const base = buildCascaderIndex([leaf('root', { hasChildren: true })]);
    const parent = leaf('mid', { hasChildren: true });
    const merged = mergeCascaderIndex(
      base,
      new Map(),
      new Map([
        ['mid', parent],
        ['end', leaf('end')],
      ]),
      new Map([
        ['mid', 'root'],
        ['end', 'mid'],
      ]),
    );
    expect(merged.byValue.get('mid')).toBe(parent);
  });

  it('merges onto an empty base and lists a repeated child once', () => {
    const merged = mergeCascaderIndex(buildCascaderIndex([]), new Map([['nowhere', [leaf('n')]]]));
    expect(merged.roots).toEqual([]);
    expect(values(merged.all)).toEqual(['n']);

    const base = buildCascaderIndex([leaf('a')]);
    base.childrenOf.set(CASCADER_ROOT_KEY, [leaf('a'), leaf('a')]);
    expect(values(mergeCascaderIndex(base, new Map([['a', [leaf('b')]]])).all)).toEqual(['a', 'b']);
  });

  it('shows no rows under an expanded branch that has not loaded', () => {
    const index = buildCascaderIndex([leaf('lazy', { hasChildren: true })]);
    expect(flattenCascaderTree(index, new Set(['lazy']))).toHaveLength(1);
  });

  it('cascades around disabled, unknown and hidden descendants', () => {
    const index = buildCascaderIndex([
      leaf('p', { children: [leaf('a'), leaf('off', { disabled: true })] }),
    ]);
    index.parentOf.set('ghost', 'p');
    const selectable = (node: CascaderNode) => !isCascaderDisabled(index, node);
    expect(applyCascadeSelection(index, [], 'p', true, selectable).toSorted()).toEqual(['a', 'p']);
    expect(applyCascadeSelection(index, [], 'a', true, selectable).toSorted()).toEqual(['a', 'p']);

    const hiddenOnly = buildCascaderIndex([leaf('q', { children: [leaf('h')] })]);
    expect(
      applyCascadeSelection({ ...hiddenOnly, hidden: new Set(['h']) }, ['q'], 'h', false),
    ).toEqual([]);
    expect([...getCascaderIndeterminateFrom(new Map([['z', 0]]), [])]).toEqual([]);
  });

  it('walks a chain up to its root while looking for cycles', () => {
    const parents = new Map([
      ['c', 'b'],
      ['b', 'a'],
    ]);
    expect(
      findCascaderDataIssues([leaf('a'), leaf('b'), leaf('c')], (node) => parents.get(node.value))
        .cycles,
    ).toEqual([]);
  });
});
