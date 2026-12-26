import {
  filterIssueLabel,
  resolveFilterLabels,
  DEFAULT_FILTER_LABELS,
  stepPlaceholder,
} from '@repo/ui/components/filters/filters-i18n';
import {
  applyFilterExclusiveSelection,
  buildFilterIndex,
  collapseFilterPath,
  computeFilterSchemaSignature,
  createFilterIdFactory,
  filterCombinatorSlot,
  filterFilterOptions,
  findFilterSchemaIssues,
  formatFilterPath,
  getFilterChildren,
  getFilterField,
  getFilterFieldChain,
  getFilterFieldCount,
  isFilterFieldPickable,
  isFilterFieldSelectable,
  joinFilterPath,
  matchesFilterQuery,
  normalizeFilterQuery,
  parentFilterKey,
  resetFilterWarnings,
  searchFilterDeep,
  splitFilterPath,
  warnFilterOnce,
  FILTER_ROOT_KEY,
} from '@repo/ui/components/filters/filters-lib';
import {
  coerceFilterValue,
  createFilterOperators,
  DEFAULT_FILTER_OPERATORS,
  DEFAULT_FILTER_OPERATOR_LABELS,
  getDefaultFilterOperator,
  negateFilterOperator,
  operatorTakesValue,
  resolveFilterOperators,
  getFilterOperator,
} from '@repo/ui/components/filters/filters-operators';
import {
  clearFilterQuery,
  collectFilterIssues,
  copyFilterNodeTo,
  countFilterRules,
  createFilterGroup,
  createFilterQuery,
  createFilterRule,
  duplicateFilterNode,
  findFilterNode,
  findFilterRule,
  flattenFilterConditions,
  insertFilterNode,
  isFilterQueryEmpty,
  moveFilterNode,
  moveFilterNodeTo,
  pruneFilterQuery,
  removeFilterNode,
  toggleFilterCombinator,
  unwrapFilterGroup,
  updateFilterRule,
  wrapFilterNodeInGroup,
} from '@repo/ui/components/filters/filters-query';
import type { FilterField } from '@repo/ui/components/filters/filters-types';

const fields: FilterField[] = [
  { id: 'title', label: 'Title', type: 'text', keywords: ['subject'] },
  {
    id: 'company',
    label: 'Company',
    fields: [
      { id: 'name', label: 'Name', type: 'text' },
      { id: 'size', label: 'Size', type: 'number', disabled: true },
    ],
  },
];

const title = createFilterRule({ id: 'a', path: ['title'], operator: 'contains', value: 'bug' });
const status = createFilterRule({ id: 'b', path: ['status'], operator: 'is', value: 'todo' });
const nested = createFilterGroup({ id: 'g', combinator: 'or', rules: [status] });
const query = createFilterQuery([title, nested]);

describe('filters query tree', () => {
  it('flattens complete rules into conditions with array values', () => {
    const draft = createFilterRule({ id: 'c', path: ['x'], operator: '' });
    const withDraft = insertFilterNode(query, draft);

    expect(flattenFilterConditions(withDraft)).toEqual([
      { path: ['title'], field: 'title', operator: 'contains', values: ['bug'], negated: false },
      { path: ['status'], field: 'status', operator: 'is', values: ['todo'], negated: false },
    ]);
    expect(countFilterRules(withDraft)).toBe(3);
    expect(isFilterQueryEmpty(createFilterQuery())).toBe(true);
  });

  it('updates one rule and keeps untouched subtrees by identity', () => {
    const next = updateFilterRule(query, 'a', { value: 'crash' });

    expect(findFilterRule(next, 'a')?.value).toBe('crash');
    expect(next.rules.at(1)).toBe(nested);
    expect(updateFilterRule(query, 'missing', { value: 'x' })).toBe(query);
  });

  it('prunes a group emptied by a removal', () => {
    expect(removeFilterNode(query, 'b').rules).toEqual([title]);
    expect(removeFilterNode(query, 'missing')).toBe(query);
  });

  it('inserts, moves and clamps', () => {
    const extra = createFilterRule({ id: 'x', path: ['x'], operator: 'is' });

    expect(insertFilterNode(query, extra, 'g', 99).rules.at(1)).toMatchObject({
      rules: [status, extra],
    });
    expect(moveFilterNode(query, 'a', 1).rules.map((node) => node.id)).toEqual(['g', 'a']);
    expect(moveFilterNode(query, 'a', -1)).toBe(query);
    expect(moveFilterNodeTo(query, 'a', 'g', 0).rules).toHaveLength(1);
    expect(moveFilterNodeTo(query, 'g', 'g', 0)).toBe(query);
  });

  it('duplicates and copies with fresh ids all the way down', () => {
    const nextId = createFilterIdFactory('n');
    const duplicated = duplicateFilterNode(query, 'g', nextId);

    expect(duplicated.rules.map((node) => node.id)).toEqual(['a', 'g', 'n1']);
    expect(findFilterNode(duplicated, 'n2')?.parent?.id).toBe('n1');
    expect(copyFilterNodeTo(query, 'a', 'g', 0, nextId).rules).toHaveLength(2);
  });

  it('wraps, unwraps, toggles and clears', () => {
    const wrapped = wrapFilterNodeInGroup(query, 'a', 'w');

    expect(wrapped.rules.at(0)).toMatchObject({ type: 'group', combinator: 'or', rules: [title] });
    expect(unwrapFilterGroup(wrapped, 'w').rules).toEqual(query.rules);
    expect(toggleFilterCombinator(query, 'root').combinator).toBe('or');
    expect(clearFilterQuery(query).rules).toEqual([]);
    expect(pruneFilterQuery(createFilterQuery([createFilterGroup({ id: 'e' })])).rules).toEqual([]);
  });

  it('reports every reason a query cannot run', () => {
    const issues = collectFilterIssues(
      createFilterQuery([
        createFilterRule({ id: 'noop', path: ['a'], operator: '' }),
        createFilterRule({ id: 'blank', path: ['a'], operator: 'is', value: '' }),
        createFilterRule({ id: 'half', path: ['n'], operator: 'between', value: [1, ''] }),
        createFilterRule({ id: 'back', path: ['n'], operator: 'between', value: [5, 1] }),
        createFilterRule({ id: 'zero', path: ['a'], operator: 'is', value: 0 }),
        createFilterGroup({ id: 'empty' }),
      ]),
      (rule) => (rule.operator === 'between' ? 'range' : 'one'),
      (rule) => (rule.id === 'zero' ? 'Must be positive' : null),
    );

    expect(issues.map((issue) => [issue.nodeId, issue.reason])).toEqual([
      ['noop', 'missing-operator'],
      ['blank', 'missing-value'],
      ['half', 'incomplete-range'],
      ['back', 'reversed-range'],
      ['zero', 'custom'],
      ['empty', 'empty-group'],
    ]);
    const custom = issues.find((issue) => issue.reason === 'custom');
    if (!custom) throw new Error('no custom issue');
    expect(filterIssueLabel(custom, DEFAULT_FILTER_LABELS)).toBe('Must be positive');
    expect(filterIssueLabel('reversed-range', DEFAULT_FILTER_LABELS)).toBe(
      DEFAULT_FILTER_LABELS.issueRangeOrder,
    );
  });
});

describe('filters schema index', () => {
  it('indexes nested fields by path', () => {
    const index = buildFilterIndex(fields);

    expect(getFilterField(index, ['company', 'name'])?.label).toBe('Name');
    expect(getFilterChildren(index, []).map((field) => field.id)).toEqual(['title', 'company']);
    expect(getFilterChildren(index, ['company'])).toHaveLength(2);
    expect(getFilterFieldChain(index, ['company', 'name']).map((field) => field.label)).toEqual([
      'Company',
      'Name',
    ]);
    expect(formatFilterPath(index, ['company', 'name'], ' > ')).toBe('Company > Name');
    expect(formatFilterPath(index, ['gone'], ' > ')).toBe('gone');
  });

  it('returns a usable empty index for an empty schema', () => {
    const index = buildFilterIndex([]);

    expect(index.all).toEqual([]);
    expect(index.roots).toEqual([]);
    expect(index.byPath.size).toBe(0);
    expect(getFilterChildren(index, [])).toEqual([]);
    expect(getFilterField(index, ['title'])).toBeUndefined();
    expect(index.signature).toBe(computeFilterSchemaSignature([]));
    expect(buildFilterIndex([], index)).toBe(index);
    expect(buildFilterIndex(fields, index).roots).toHaveLength(2);
  });

  it('reuses the previous index for an equal schema and rebuilds for a new one', () => {
    const index = buildFilterIndex(fields);

    expect(buildFilterIndex([...fields], index)).toBe(index);
    expect(buildFilterIndex([{ id: 'title', label: 'Name' }], index)).not.toBe(index);
  });

  it('applies the pickable, selectable and search rules', () => {
    const index = buildFilterIndex(fields);
    const company = fields.find((field) => field.id === 'company');
    const titleField = fields.find((field) => field.id === 'title');
    if (!company || !titleField) throw new Error('schema fields missing');

    expect(isFilterFieldPickable(company)).toBe(false);
    expect(isFilterFieldSelectable({ ...company, selectable: true })).toBe(true);
    expect(getFilterFieldCount(company)).toBe(2);
    expect(searchFilterDeep(index, 'subj').map((entry) => entry.path)).toEqual([['title']]);
    expect(searchFilterDeep(index, 'size')).toEqual([]);
    expect(matchesFilterQuery(titleField, normalizeFilterQuery('  TIT '))).toBe(true);
    expect(
      filterFilterOptions([{ value: 'a', label: 'Alpha', keywords: ['first'] }], 'fir'),
    ).toHaveLength(1);
  });

  it('keeps path helpers and schema diagnostics consistent', () => {
    expect(splitFilterPath(joinFilterPath(['a', 'b']))).toEqual(['a', 'b']);
    expect(parentFilterKey(['a'])).toBe(FILTER_ROOT_KEY);
    expect(parentFilterKey(['a', 'b'])).toBe('a');
    expect([0, 1, 2].map(filterCombinatorSlot)).toEqual(['where', 'toggle', 'echo']);
    const issues = findFilterSchemaIssues(
      [
        { id: 'a', label: 'A', defaultOperator: 'nope' },
        { id: 'a', label: 'B' },
        { id: '', label: 'C' },
      ],
      (field) => resolveFilterOperators(field),
    );
    expect(issues.duplicatePaths).toEqual(['a']);
    expect(issues.emptyIds).toEqual(['']);
    expect(issues.unknownDefaultOperators).toEqual(['a -> nope']);
  });

  it('collapses a long chain with an ellipsis only when asked', () => {
    const chain = ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id.toUpperCase() }));

    expect(collapseFilterPath(chain)).toHaveLength(4);
    expect(
      collapseFilterPath(chain, { collapse: 'middle', maxSegments: 2 }).map(
        (segment) => segment.type,
      ),
    ).toEqual(['field', 'ellipsis', 'field']);
  });

  it('keeps exclusive options exclusive', () => {
    const isExclusive = (value: string) => value === 'none';

    expect(applyFilterExclusiveSelection(['a', 'none'], ['a'], isExclusive)).toEqual(['none']);
    expect(applyFilterExclusiveSelection(['none', 'a'], ['none'], isExclusive)).toEqual(['a']);
    expect(applyFilterExclusiveSelection([], ['none'], isExclusive)).toEqual([]);
  });

  it('warns once per key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    resetFilterWarnings();
    warnFilterOnce('k', 'message');
    warnFilterOnce('k', 'message');

    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe('filters operators and labels', () => {
  const select = DEFAULT_FILTER_OPERATORS.select;

  it('builds a labelled catalog with arity', () => {
    const catalog = createFilterOperators({ ...DEFAULT_FILTER_OPERATOR_LABELS, is: 'equals' });

    expect(getFilterOperator(catalog.select, 'is')).toMatchObject({
      label: 'equals',
      arity: 'one',
    });
    expect(operatorTakesValue(getFilterOperator(select, 'empty'))).toBe(false);
  });

  it('prefers a field own operators and default operator', () => {
    const custom = [
      { value: 'x', label: 'X', hidden: true },
      { value: 'y', label: 'Y' },
    ];

    expect(resolveFilterOperators({ id: 'f', label: 'F', operators: () => custom })).toBe(custom);
    expect(getDefaultFilterOperator({ id: 'f', label: 'F' }, custom)).toBe('y');
    expect(getDefaultFilterOperator({ id: 'f', label: 'F', defaultOperator: 'x' }, custom)).toBe(
      'x',
    );
  });

  it('negates through the inverse and reshapes values by arity', () => {
    const is = getFilterOperator(select, 'is');
    const many = getFilterOperator(select, 'is_any_of');

    expect(negateFilterOperator(is, select, false)).toEqual({ operator: 'is_not', negated: false });
    expect(negateFilterOperator({ value: 'z', label: 'Z' }, select, false)).toEqual({
      operator: 'z',
      negated: true,
    });
    expect(coerceFilterValue('a', is, many)).toEqual(['a']);
    expect(coerceFilterValue(['a', 'b'], many, is)).toBe('a');
    expect(coerceFilterValue('a', is, getFilterOperator(select, 'empty'))).toBeUndefined();
  });

  it('merges label overrides and picks a placeholder per step', () => {
    const labels = resolveFilterLabels({ addFilter: 'New filter' });

    expect(labels.addFilter).toBe('New filter');
    expect(labels.clear).toBe(DEFAULT_FILTER_LABELS.clear);
    expect(stepPlaceholder('field', labels)).toBe(labels.searchFields);
    expect(stepPlaceholder('value', labels)).toBe(labels.searchOptions);
  });
});
