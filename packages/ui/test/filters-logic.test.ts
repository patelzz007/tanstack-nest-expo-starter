import {
  createFilterFocusStore,
  createFilterResolutionStore,
  createFilterRowStateStore,
  filterControlSizes,
  filterReadOnlyProps,
} from '@repo/ui/components/filters/filters-context';
import {
  applyFilterRelative,
  formatFilterDate,
  isFilterTime,
  parseFilterDate,
  resolveFilterDate,
  toFilterDateValue,
  type FilterDateValue,
} from '@repo/ui/components/filters/filters-date';
import {
  createFilterDraft,
  filterDraftReducer,
  isFilterDraftCommittable,
} from '@repo/ui/components/filters/filters-draft';
import {
  DEFAULT_FILTER_LABELS,
  filterIssueLabel,
  resolveFilterLabels,
  stepPlaceholder,
} from '@repo/ui/components/filters/filters-i18n';
import {
  applyFilterExclusiveSelection,
  buildFilterIndex,
  collapseFilterPath,
  computeFilterSchemaSignature,
  filterFilterLevel,
  filterFilterOptions,
  findFilterSchemaIssues,
  getFilterFieldChain,
  getFilterFieldCount,
  isFilterFieldPickable,
  isFilterFieldSelectable,
  matchesFilterQuery,
  searchFilterDeep,
  warnFilterOnce,
  resetFilterWarnings,
} from '@repo/ui/components/filters/filters-lib';
import {
  coerceFilterValue,
  createFilterOperators,
  DEFAULT_FILTER_OPERATORS,
  getDefaultFilterOperator,
  getFilterArity,
  getFilterOperator,
  negateFilterOperator,
  resolveFilterOperators,
} from '@repo/ui/components/filters/filters-operators';
import {
  clearFilterQuery,
  collectFilterIssues,
  copyFilterNodeTo,
  createFilterGroup,
  createFilterQuery,
  createFilterRule,
  duplicateFilterNode,
  findFilterNode,
  findFilterRule,
  flattenFilterConditions,
  moveFilterNode,
  moveFilterNodeTo,
  pruneFilterQuery,
  removeFilterNode,
  toFilterValues,
  toggleFilterCombinator,
  unwrapFilterGroup,
  wrapFilterNodeInGroup,
} from '@repo/ui/components/filters/filters-query';
import type { FilterField, FilterOperator } from '@repo/ui/components/filters/filters-types';
import type { DataValue } from '@repo/ui/lib/types';

/** A fixed Wednesday, so relative phrases have one answer. */
const now = new Date(2026, 7, 12, 15, 30);

describe('filter dates', () => {
  it.each([
    ['today', 'day', 0],
    ['now', 'day', 0],
    ['tomorrow', 'day', 1],
    ['yesterday', 'day', -1],
    ['next week', 'week', 1],
    ['last month', 'month', -1],
    ['this year', 'year', 0],
    ['in 3 days', 'day', 3],
    ['2 weeks ago', 'week', -2],
    ['1 month', 'month', 1],
    ['next friday', 'day', 2],
    ['friday', 'day', 2],
    ['this monday', 'day', 5],
    ['wednesday', 'day', 7],
    ['last wednesday', 'day', -7],
    ['last monday', 'day', -2],
    ['last friday', 'day', -5],
  ])('reads "%s" as a relative value', (text, unit, offset) => {
    expect(parseFilterDate(text, now)).toEqual({ relative: { unit, offset } });
  });

  it('reads an explicit date as an absolute day', () => {
    expect(parseFilterDate('  2026-08-14 ', now)).toEqual({ date: '2026-08-14' });
    expect(parseFilterDate('Aug 14', now)).toEqual({ date: '2026-08-14' });
    expect(parseFilterDate('14 August 2025')).toEqual({ date: '2025-08-14' });
  });

  it('gives up on text that names no date', () => {
    expect(parseFilterDate('   ', now)).toBeNull();
    expect(parseFilterDate('someday', now)).toBeNull();
    expect(parseFilterDate('42 parsecs', now)).toBeNull();
  });

  it('reads the clock when none is passed for a weekday', () => {
    expect(parseFilterDate('monday')?.relative?.unit).toBe('day');
  });

  it('applies each relative unit from the start of the day', () => {
    expect(applyFilterRelative({ unit: 'day', offset: 1 }, now)).toEqual(new Date(2026, 7, 13));
    expect(applyFilterRelative({ unit: 'week', offset: 1 }, now)).toEqual(new Date(2026, 7, 19));
    expect(applyFilterRelative({ unit: 'month', offset: 1 }, now)).toEqual(new Date(2026, 8, 12));
    expect(applyFilterRelative({ unit: 'year', offset: -1 }, now)).toEqual(new Date(2025, 7, 12));
  });

  it('resolves a stored value to a day or to nothing', () => {
    expect(resolveFilterDate(undefined)).toBeNull();
    expect(resolveFilterDate({})).toBeNull();
    expect(resolveFilterDate({ date: 'not a date' })).toBeNull();
    expect(resolveFilterDate({ date: '2026-01-02' }, now)).toEqual(new Date(2026, 0, 2));
    expect(resolveFilterDate({ date: '2026-01-02' })).toEqual(new Date(2026, 0, 2));
    expect(resolveFilterDate({ relative: { unit: 'day', offset: 0 } }, now)).toEqual(
      new Date(2026, 7, 12),
    );
    expect(resolveFilterDate({ relative: { unit: 'day', offset: 0 } })).toBeInstanceOf(Date);
  });

  it('stores an absolute day with its optional time', () => {
    expect(toFilterDateValue(now)).toEqual({ date: '2026-08-12' });
    expect(toFilterDateValue(now, '09:15')).toEqual({ date: '2026-08-12', time: '09:15' });
  });

  it.each<[FilterDateValue, string]>([
    [{ relative: { unit: 'day', offset: 0 } }, 'today'],
    [{ relative: { unit: 'day', offset: 1 } }, 'tomorrow'],
    [{ relative: { unit: 'day', offset: -1 } }, 'yesterday'],
    [{ relative: { unit: 'week', offset: 1 } }, 'in 1 week'],
    [{ relative: { unit: 'week', offset: 2 } }, 'in 2 weeks'],
    [{ relative: { unit: 'month', offset: -3 } }, '3 months ago'],
    [{ relative: { unit: 'year', offset: 0 } }, 'this year'],
    [{ date: '2026-08-14' }, 'Aug 14, 2026'],
    [{ date: '2026-08-14', time: '10:00' }, 'Aug 14, 2026 10:00'],
    [{ date: 'bad' }, ''],
  ])('words %o as "%s"', (value, text) => {
    expect(formatFilterDate(value, now)).toBe(text);
  });

  it('words nothing for no value and validates a time', () => {
    expect(formatFilterDate(undefined)).toBe('');
    expect(isFilterTime('23:59')).toBe(true);
    expect(isFilterTime('24:00')).toBe(false);
  });
});

describe('filter draft reducer', () => {
  const draft = createFilterDraft();
  const amend = filterDraftReducer(null, {
    type: 'openAmend',
    ruleId: 'r',
    step: 'value',
    path: ['company', 'name'],
    operator: 'is',
    value: 'a',
  });

  it('opens for create and amend beside the field', () => {
    expect(filterDraftReducer(null, { type: 'openCreate' })).toEqual(draft);
    expect(
      filterDraftReducer(null, { type: 'openCreate', cascaderPath: ['company'] })?.cascaderPath,
    ).toEqual(['company']);
    expect(amend).toMatchObject({ step: 'value', ruleId: 'r', cascaderPath: ['company'] });
    expect(
      filterDraftReducer(null, {
        type: 'openAmend',
        ruleId: 'r',
        step: 'field',
        path: ['title'],
        operator: null,
        value: undefined,
        cascaderPath: ['x'],
      })?.cascaderPath,
    ).toEqual(['x']);
    expect(filterDraftReducer(amend, { type: 'close' })).toBeNull();
  });

  it('ignores every edit while closed', () => {
    expect(filterDraftReducer(null, { type: 'setCascaderPath', path: [] })).toBeNull();
    expect(filterDraftReducer(null, { type: 'setQuery', query: 'a' })).toBeNull();
    expect(
      filterDraftReducer(null, { type: 'selectField', path: [], defaultOperator: null }),
    ).toBeNull();
    expect(
      filterDraftReducer(null, {
        type: 'selectOperator',
        operator: 'is',
        arity: 'one',
        value: undefined,
      }),
    ).toBeNull();
    expect(filterDraftReducer(null, { type: 'setValue', value: 1 })).toBeNull();
    expect(filterDraftReducer(null, { type: 'commit' })).toBeNull();
    expect(filterDraftReducer(null, { type: 'back' })).toBeNull();
    expect(filterDraftReducer(null, { type: 'goto', step: 'value' })).toBeNull();
  });

  it('keeps identity for a no-op browse, search or step', () => {
    expect(filterDraftReducer(draft, { type: 'setCascaderPath', path: draft.cascaderPath })).toBe(
      draft,
    );
    expect(filterDraftReducer(draft, { type: 'setQuery', query: '' })).toBe(draft);
    expect(filterDraftReducer(draft, { type: 'goto', step: 'field' })).toBe(draft);
  });

  it('records browsing, search, values and steps', () => {
    expect(
      filterDraftReducer(draft, { type: 'setCascaderPath', path: ['a'] })?.cascaderPath,
    ).toEqual(['a']);
    expect(filterDraftReducer(draft, { type: 'setQuery', query: 'q' })?.query).toBe('q');
    expect(filterDraftReducer(draft, { type: 'setValue', value: 2 })?.value).toBe(2);
    expect(filterDraftReducer(draft, { type: 'goto', step: 'value' })?.step).toBe('value');
    expect(
      filterDraftReducer(draft, { type: 'selectField', path: ['t'], defaultOperator: 'is' }),
    ).toMatchObject({ status: 'ready', step: 'operator', operator: 'is' });
  });

  it('skips the value step for a valueless operator', () => {
    expect(
      filterDraftReducer(amend, {
        type: 'selectOperator',
        operator: 'empty',
        arity: 'none',
        value: 'a',
      }),
    ).toMatchObject({ status: 'ready', value: undefined });
    expect(
      filterDraftReducer(amend, {
        type: 'selectOperator',
        operator: 'is',
        arity: 'one',
        value: 'b',
      }),
    ).toMatchObject({ status: 'editing', step: 'value', value: 'b' });
  });

  it('commits the given value, else the drafted one', () => {
    expect(filterDraftReducer(amend, { type: 'commit' })).toMatchObject({
      status: 'ready',
      value: 'a',
    });
    expect(filterDraftReducer(amend, { type: 'commit', value: 'z' })?.value).toBe('z');
  });

  it('steps back through the flow and then closes', () => {
    const operator = filterDraftReducer(amend, { type: 'back' });
    const field = filterDraftReducer(operator, { type: 'back' });

    expect(operator?.step).toBe('operator');
    expect(field?.step).toBe('field');
    expect(filterDraftReducer(field, { type: 'back' })).toBeNull();
  });

  it('is committable once it has a path', () => {
    expect(isFilterDraftCommittable(null)).toBe(false);
    expect(isFilterDraftCommittable(draft)).toBe(false);
    expect(isFilterDraftCommittable(amend)).toBe(true);
  });
});

describe('filter stores', () => {
  it('notifies the focus store only on a real change', () => {
    const store = createFilterFocusStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.set({ id: 'a', segment: 'value', autoOpen: false });
    store.set({ id: 'a', segment: 'value', autoOpen: false });
    store.set({ id: 'a', segment: 'value', autoOpen: true });
    store.set({ id: 'a', segment: 'menu', autoOpen: true });
    unsubscribe();
    store.set({ id: null, segment: null, autoOpen: false });

    expect(listener).toHaveBeenCalledTimes(3);
    expect(store.getSnapshot().id).toBeNull();
  });

  it('tracks touched and pending rows and resets them', () => {
    const store = createFilterRowStateStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.reset();
    store.unmark('a');
    store.resolvePending('a');
    expect(listener).not.toHaveBeenCalled();

    store.mark('a');
    store.mark('a');
    expect(store.has('a')).toBe(true);
    expect(store.touched()).toEqual(new Set(['a']));
    store.unmark('a');
    store.markPending('b');
    store.markPending('b');
    expect(store.isPending('b')).toBe(true);
    store.resolvePending('b');
    store.markPending('b');
    store.reset();
    expect(store.isPending('b')).toBe(false);
    store.mark('c');
    store.reset();
    expect(store.has('c')).toBe(false);
    unsubscribe();
  });

  it('claims unresolved values once and frees them on release', () => {
    const store = createFilterResolutionStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const ada = { value: 'ada', label: 'Ada' };

    store.release('owner', ['x']);
    expect(store.claim('owner', ['ada', 'bob'])).toEqual(['ada', 'bob']);
    expect(store.claim('owner', ['ada', 'bob'])).toEqual([]);
    store.release('owner', ['bob']);
    expect(store.claim('owner', ['bob'])).toEqual(['bob']);

    store.set('owner', [ada]);
    store.set('owner', [ada]);
    expect(store.getVersion()).toBe(1);
    expect(store.get('owner', 'ada')).toBe(ada);
    expect(store.get('nobody', 'ada')).toBeUndefined();
    store.release('owner', ['ada']);
    expect(store.claim('owner', ['ada'])).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('describes read-only controls and sizes', () => {
    expect(filterReadOnlyProps({ disabled: false, readOnly: true })).toEqual({
      'aria-disabled': true,
      'data-readonly': '',
    });
    expect(filterReadOnlyProps({ disabled: true, readOnly: true })).toBeNull();
    expect(filterReadOnlyProps({ disabled: false, readOnly: false })).toBeNull();
    expect(filterControlSizes({ size: 'sm' })).toEqual({ button: 'sm', icon: 'icon-sm' });

    // A JavaScript caller can pass a size the type refuses.
    const fromScript: { size: 'sm' | 'default' } = { size: 'sm' };
    Reflect.set(fromScript, 'size', 'lg');
    expect(filterControlSizes(fromScript)).toEqual({ button: 'default', icon: 'icon' });
  });
});

describe('filter value lists and bounds', () => {
  it('normalises a value to a list', () => {
    expect(toFilterValues(undefined)).toEqual([]);
    expect(toFilterValues(null)).toEqual([]);
    expect(toFilterValues(0)).toEqual([0]);
    expect(toFilterValues(['a'])).toEqual(['a']);
  });

  it('flattens list, empty and negated values', () => {
    const conditions = flattenFilterConditions(
      createFilterQuery([
        createFilterRule({ id: 'a', path: [], operator: 'is', value: ['x', 'y'] }),
        createFilterRule({ id: 'b', path: ['b'], operator: 'empty', negated: true }),
        createFilterRule({ id: 'c', path: ['c'], operator: 'is', value: null }),
      ]),
    );

    expect(conditions).toEqual([
      { path: [], field: '', operator: 'is', values: ['x', 'y'], negated: false },
      { path: ['b'], field: 'b', operator: 'empty', values: [], negated: true },
      { path: ['c'], field: 'c', operator: 'is', values: [], negated: false },
    ]);
  });

  const reasons = (value: DataValue) =>
    collectFilterIssues(
      createFilterQuery([createFilterRule({ id: 'r', path: ['n'], operator: 'between', value })]),
      () => 'range',
    ).map((issue) => issue.reason);

  it.each([
    ['numbers', [2, 1], ['reversed-range']],
    ['infinities', [Number.POSITIVE_INFINITY, 1], ['reversed-range']],
    ['an ordered negative infinity', [Number.NEGATIVE_INFINITY, 1], []],
    ['a NaN bound', [Number.NaN, 1], []],
    ['dates', [new Date(2026, 1, 1), new Date(2025, 1, 1)], ['reversed-range']],
    ['an invalid date', [new Date('x'), new Date(2025, 1, 1)], []],
    ['another invalid date', [new Date(2025, 1, 1), new Date('x')], []],
    ['ISO strings', ['2026-02-01', '2025-01-01'], ['reversed-range']],
    ['words', ['red', '2025-01-01'], []],
    ['other words', ['2025-01-01', 'blue'], []],
    ['mixed kinds', [1, '2025-01-01'], []],
    ['one bound', [1], ['incomplete-range']],
    ['a missing first bound', [undefined, 1], ['incomplete-range']],
    ['nothing', undefined, ['incomplete-range']],
  ])('judges a range of %s', (_name, value, expected) => {
    expect(reasons(value)).toEqual(expected);
  });

  it('skips rules it cannot judge and accepts valueless ones', () => {
    const query = createFilterQuery([
      createFilterRule({ id: 'x', path: ['x'], operator: '' }),
      createFilterRule({ id: 'e', path: ['e'], operator: 'empty' }),
      createFilterRule({ id: 'm', path: ['m'], operator: 'is', value: null }),
      createFilterRule({ id: 'ok', path: ['m'], operator: 'is', value: ['a'] }),
    ]);

    expect(
      collectFilterIssues(query, (rule) => {
        if (rule.id === 'x') return null;
        return rule.id === 'e' ? 'none' : 'one';
      }).map((issue) => issue.nodeId),
    ).toEqual(['m']);
  });
});

describe('filter tree refusals', () => {
  const rule = createFilterRule({ id: 'a', path: ['a'], operator: 'is', value: 'x' });
  const inner = createFilterRule({ id: 'b', path: ['b'], operator: 'is', value: 'y' });
  const deep = createFilterGroup({ id: 'd', rules: [inner] });
  const group = createFilterGroup({ id: 'g', rules: [deep] });
  const sibling = createFilterRule({ id: 's', path: ['s'], operator: 'is' });
  const query = createFilterQuery([rule, group, sibling]);
  const nextId = () => 'copy';

  it('finds nodes at any depth and nothing for unknown ids', () => {
    expect(findFilterNode(query, 'root')).toEqual({ node: query, parent: null, index: -1 });
    expect(findFilterNode(query, 's')?.index).toBe(2);
    expect(findFilterNode(query, 'b')?.parent?.id).toBe('d');
    expect(findFilterNode(query, 'nope')).toBeNull();
    expect(findFilterRule(query, 'g')).toBeNull();
    expect(findFilterRule(query, 'nope')).toBeNull();
  });

  it('keeps untouched groups while removing deep nodes', () => {
    expect(removeFilterNode(query, 's').rules.at(1)).toBe(group);
    expect(removeFilterNode(query, 'b').rules).toEqual([rule, sibling]);
  });

  it('returns the same query for moves that cannot happen', () => {
    expect(duplicateFilterNode(query, 'root', nextId)).toBe(query);
    expect(duplicateFilterNode(query, 'nope', nextId)).toBe(query);
    expect(moveFilterNode(query, 'root', 1)).toBe(query);
    expect(moveFilterNode(query, 'nope', 1)).toBe(query);
    expect(moveFilterNode(query, 's', 1)).toBe(query);
    expect(moveFilterNode(query, 'a', 0)).toBe(query);
    expect(moveFilterNodeTo(query, 'root', 'g', 0)).toBe(query);
    expect(moveFilterNodeTo(query, 'nope', 'g', 0)).toBe(query);
    expect(moveFilterNodeTo(query, 'g', 'd', 0)).toBe(query);
    expect(moveFilterNodeTo(query, 'a', 's', 0)).toBe(query);
    expect(moveFilterNodeTo(query, 'a', 'nope', 0)).toBe(query);
    expect(moveFilterNodeTo(query, 'a', 'root', 1)).toBe(query);
    expect(copyFilterNodeTo(query, 'root', 'g', 0, nextId)).toBe(query);
    expect(copyFilterNodeTo(query, 'nope', 'g', 0, nextId)).toBe(query);
    expect(copyFilterNodeTo(query, 'a', 's', 0, nextId)).toBe(query);
    expect(copyFilterNodeTo(query, 'a', 'nope', 0, nextId)).toBe(query);
    expect(wrapFilterNodeInGroup(query, 'root', 'w')).toBe(query);
    expect(wrapFilterNodeInGroup(query, 'nope', 'w')).toBe(query);
    expect(unwrapFilterGroup(query, 'root')).toBe(query);
    expect(unwrapFilterGroup(query, 'a')).toBe(query);
    expect(unwrapFilterGroup(query, 'nope')).toBe(query);
    expect(toggleFilterCombinator(query, 'a')).toBe(query);
    expect(toggleFilterCombinator(query, 'nope')).toBe(query);
    expect(clearFilterQuery(createFilterQuery()).rules).toEqual([]);
  });

  it('moves within and across groups', () => {
    const later = moveFilterNodeTo(query, 'a', 'root', 3);

    expect(later.rules.map((node) => node.id)).toEqual(['g', 's', 'a']);
    expect(moveFilterNodeTo(query, 's', 'root', 0).rules.map((node) => node.id)).toEqual([
      's',
      'a',
      'g',
    ]);
    expect(toggleFilterCombinator(toggleFilterCombinator(query, 'g'), 'g')).toEqual(query);
  });

  it('prunes empty groups and collapses a group of one group', () => {
    const pruned = pruneFilterQuery(
      createFilterQuery([
        createFilterGroup({
          id: 'o',
          rules: [createFilterGroup({ id: 'i', rules: [rule, inner] })],
        }),
        createFilterGroup({ id: 'one', rules: [rule] }),
        createFilterGroup({ id: 'none', rules: [createFilterGroup({ id: 'e' })] }),
        sibling,
      ]),
    );

    expect(pruned.rules.map((node) => node.id)).toEqual(['i', 'one', 's']);
  });
});

describe('filter schema helpers', () => {
  const rich: FilterField = {
    id: 'rich',
    label: 'Rich',
    type: 'select',
    defaultOperator: 'is',
    column: 'col',
    selectable: true,
    disabled: true,
    icon: 'i',
    count: 4,
    keywords: ['k'],
    editor: 'custom',
    renderValue: () => null,
    loadOptions: () => [],
    resolveValues: () => [],
    options: [
      { value: 'a', label: 'A' },
      { value: 'n', label: 'N', exclusive: true },
    ],
    operators: [{ value: 'is', label: 'is' }],
  };

  it('changes the signature with each structural part', () => {
    const base = computeFilterSchemaSignature([rich]);

    expect(base).toContain('custom');
    expect(base).toContain('n~N~x');
    expect(computeFilterSchemaSignature([{ ...rich, editor: () => null }])).not.toBe(base);
    expect(computeFilterSchemaSignature([{ ...rich, operators: () => [] }])).toMatch(/\|fn$/);
    expect(computeFilterSchemaSignature([{ id: 'p', label: 'P' }])).toBe('0:p|P||||000000|||||');
  });

  it('keeps the first of two duplicate paths', () => {
    const index = buildFilterIndex([
      { id: 'a', label: 'First', fields: [{ id: 'b', label: 'B' }] },
      { id: 'a', label: 'Second' },
      // Its joined key collides with the nested `a` then `b` path.
      { id: 'a\u0000b', label: 'Collides' },
    ]);

    expect(index.all.map((entry) => entry.field.label)).toEqual(['First', 'B']);
    expect(getFilterFieldChain(index, ['a', 'gone'])).toHaveLength(1);
  });

  it('counts, selects and picks fields', () => {
    const branch: FilterField = { id: 'p', label: 'P', fields: [{ id: 'c', label: 'C' }] };

    expect(getFilterFieldCount({ id: 'x', label: 'X' })).toBe(0);
    expect(isFilterFieldSelectable(branch)).toBe(false);
    expect(isFilterFieldSelectable(rich)).toBe(false);
    expect(isFilterFieldSelectable({ id: 'x', label: 'X' })).toBe(true);
    expect(isFilterFieldPickable(rich)).toBe(false);
    expect(isFilterFieldPickable({ id: 'x', label: 'X' })).toBe(true);
  });

  it('matches by label or keyword and searches with a limit', () => {
    const fields: FilterField[] = [
      { id: 'a', label: 'Alpha', keywords: ['one'] },
      { id: 'b', label: 'Alps' },
    ];
    const index = buildFilterIndex(fields);

    expect(matchesFilterQuery(rich, '')).toBe(true);
    expect(matchesFilterQuery(rich, 'zzz')).toBe(false);
    expect(filterFilterLevel(fields, '')).toBe(fields);
    expect(filterFilterLevel(fields, 'one')).toHaveLength(1);
    expect(searchFilterDeep(index, '')).toEqual([]);
    expect(searchFilterDeep(index, 'alp', 1)).toHaveLength(1);
    const options = [{ value: 'a', label: 'Alpha' }];
    expect(filterFilterOptions(options, '')).toBe(options);
    expect(filterFilterOptions(options, 'alp')).toEqual(options);
    expect(filterFilterOptions(options, 'zz')).toEqual([]);
    const keyed = [{ value: 'b', label: 'Beta', keywords: ['nope', 'second'] }];
    expect(filterFilterOptions(keyed, 'second')).toEqual(keyed);
  });

  it('collapses from the start and names the hidden run', () => {
    const chain = ['a', 'b', 'c'].map((id) => ({ id, label: id }));

    expect(collapseFilterPath(chain, { collapse: 'start', maxSegments: 1 })).toEqual([
      { type: 'ellipsis', hidden: chain.slice(0, 2) },
      { type: 'field', field: chain.at(2) },
    ]);
  });

  it('keeps the same array when nothing is exclusive', () => {
    const next = ['a', 'b'];

    expect(applyFilterExclusiveSelection(next, ['a'], () => false)).toBe(next);
  });

  it('reports empty branches and offered default operators', () => {
    const issues = findFilterSchemaIssues(
      [
        { id: 'e', label: 'E', selectable: true, fields: [] },
        {
          id: 'p',
          label: 'P',
          fields: [{ id: 'c', label: 'C', defaultOperator: 'contains' }],
        },
      ],
      (field) => resolveFilterOperators(field),
    );

    expect(issues.emptyBranches).toEqual(['e']);
    expect(issues.unknownDefaultOperators).toEqual([]);
  });

  it('stays silent in production', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('NODE_ENV', 'production');
    resetFilterWarnings();
    warnFilterOnce('p', 'quiet');

    expect(warn).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
    warn.mockRestore();
  });
});

describe('filter operator resolution', () => {
  const is = getFilterOperator(DEFAULT_FILTER_OPERATORS.select, 'is');
  const many = getFilterOperator(DEFAULT_FILTER_OPERATORS.select, 'is_any_of');
  const range: FilterOperator = { value: 'between', label: 'b', arity: 'range' };

  it('falls back through the catalog', () => {
    const catalog = createFilterOperators({});
    const own = [{ value: 'z', label: 'Z' }];

    expect(catalog.text.at(0)).toMatchObject({ label: 'contains', arity: 'one' });
    expect(resolveFilterOperators({ id: 'f', label: 'F', operators: own })).toBe(own);
    expect(resolveFilterOperators({ id: 'f', label: 'F' })).toBe(DEFAULT_FILTER_OPERATORS.text);

    // A JavaScript caller can hand over a catalog that is missing a type.
    const partial = createFilterOperators({});
    Reflect.deleteProperty(partial, 'number');
    expect(resolveFilterOperators({ id: 'n', label: 'N', type: 'number' }, partial)).toBe(
      partial.text,
    );
  });

  it('picks a default operator, hidden ones last', () => {
    const hidden = [{ value: 'h', label: 'H', hidden: true }];

    expect(getDefaultFilterOperator({ id: 'f', label: 'F' }, hidden)).toBe('h');
    expect(getDefaultFilterOperator({ id: 'f', label: 'F' }, [])).toBeNull();
    expect(getDefaultFilterOperator({ id: 'f', label: 'F', defaultOperator: 'gone' }, hidden)).toBe(
      'h',
    );
    expect(getFilterOperator(hidden, null)).toBeUndefined();
    expect(getFilterArity(undefined)).toBe('one');
  });

  it('negates by flag when there is no usable inverse', () => {
    expect(negateFilterOperator(undefined, [], true)).toEqual({ operator: null, negated: false });
    expect(
      negateFilterOperator({ value: 'a', label: 'A', inverse: 'gone' }, [], undefined),
    ).toEqual({ operator: 'a', negated: true });
  });

  it('reshapes a value between arities', () => {
    expect(coerceFilterValue(undefined, is, many)).toBeUndefined();
    expect(coerceFilterValue(null, is, many)).toBeNull();
    expect(coerceFilterValue('a', is, is)).toBe('a');
    expect(coerceFilterValue('a', is, range)).toEqual(['a', undefined]);
    expect(coerceFilterValue(['a', 'b', 'c'], many, range)).toEqual(['a', 'b']);
  });
});

describe('filter labels', () => {
  it('words every built-in issue', () => {
    const labels = DEFAULT_FILTER_LABELS;

    expect(filterIssueLabel('missing-operator', labels)).toBe(labels.issueOperator);
    expect(filterIssueLabel('incomplete-range', labels)).toBe(labels.issueRange);
    expect(filterIssueLabel('empty-group', labels)).toBe(labels.issueEmptyGroup);
    expect(filterIssueLabel({ reason: 'missing-value' }, labels)).toBe(labels.issueValue);
  });

  it('builds the function labels', () => {
    const labels = resolveFilterLabels();

    expect(labels).toBe(DEFAULT_FILTER_LABELS);
    expect(labels.moveToGroup(2)).toBe('Move to group 2');
    expect(labels.rowLabel('A', 1)).toBe('A, level 1');
    expect(labels.groupLabel('All', 2)).toBe('All level 2');
    expect(labels.groupAnnouncement(true)).toBe('Group added');
    expect(labels.groupAnnouncement(false)).toBe('Group removed');
    expect(labels.reorderAnnouncement('A', 1, 2)).toBe('A moved to position 1 of 2');
    expect(labels.moveAnnouncement('A', 'B', 1, 2)).toBe('A moved into B, position 1 of 2');
    expect(labels.combinatorLabel('And')).toBe('And, change combinator');
    expect(labels.chipMenu('A')).toBe('A filter options');
    expect(labels.filterLabel('A')).toBe('A');
    expect(labels.exclusiveAnnouncement('N', 1)).toBe('N selected. 1 other selection cleared.');
    expect(labels.exclusiveAnnouncement('N', 2)).toBe('N selected. 2 other selections cleared.');
    expect(labels.itemCount(3)).toBe('3 items');
    expect(labels.resultsAnnouncement(1)).toBe('1 result');
    expect(labels.resultsAnnouncement(2)).toBe('2 results');
    expect(labels.stepAnnouncement('field', 'A')).toBe('Choose an attribute. A');
    expect(labels.stepAnnouncement('operator', 'A')).toBe('Choose a condition for A');
    expect(labels.stepAnnouncement('value', 'A')).toBe('Enter a value for A');
    expect(labels.countAnnouncement(1)).toBe('1 filter applied');
    expect(labels.countAnnouncement(2)).toBe('2 filters applied');
    expect(labels.valueCount(2)).toBe('2 selected');
    expect(labels.valueDetail('2 selected', ['a', 'b'])).toBe('2 selected: a, b');
    expect(labels.valueRange('1', '2')).toBe('1 to 2');
    expect(labels.rangeFrom('A')).toBe('A from');
    expect(labels.rangeTo('A')).toBe('A to');
    expect(labels.negated('is')).toBe('not is');
    expect(labels.issueSummary(1)).toBe('1 row needs attention');
    expect(labels.issueSummary(2)).toBe('2 rows need attention');
    expect(stepPlaceholder('operator', labels)).toBe(labels.searchOperators);
  });
});
