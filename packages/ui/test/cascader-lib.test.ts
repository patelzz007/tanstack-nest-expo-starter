import {
  applyCascadeSelection,
  buildCascaderIndex,
  collapseCascaderPath,
  createCascaderMoreNode,
  findAmbiguousCascaderLabels,
  findCascaderDataIssues,
  flattenCascaderTree,
  getCascaderCheckedValues,
  getCascaderCount,
  getCascaderIndeterminate,
  getCascaderMoreParent,
  getCascaderPath,
  isCascaderSelectable,
  mergeCascaderIndex,
  searchCascaderDeep,
} from '@repo/ui/components/cascader/cascader-lib';
import type { CascaderNode } from '@repo/ui/components/cascader/cascader-types';

const tree: CascaderNode[] = [
  {
    value: 'eng',
    label: 'Engineering',
    children: [
      { value: 'ada', label: 'Ada', keywords: ['lovelace'] },
      { value: 'bob', label: 'Bob' },
    ],
  },
  { value: 'ops', label: 'Operations', disabled: true, children: [{ value: 'cy', label: 'Cy' }] },
];

const index = buildCascaderIndex(tree);
const node = (value: string): CascaderNode => {
  const found = index.byValue.get(value);
  if (!found) throw new Error(`missing fixture node ${value}`);
  return found;
};

describe('cascader helpers', () => {
  it('indexes a nested tree and a flat parent list the same way', () => {
    const flat = buildCascaderIndex(
      [
        { value: 'ada', label: 'Ada' },
        { value: 'eng', label: 'Engineering' },
      ],
      (item) => (item.value === 'ada' ? 'eng' : null),
    );

    expect(getCascaderPath(index, 'ada').map((item) => item.label)).toEqual(['Engineering', 'Ada']);
    expect(getCascaderPath(flat, 'ada').map((item) => item.label)).toEqual(['Engineering', 'Ada']);
    expect(getCascaderCount(index, node('eng'))).toBe(2);
    expect(index.depthOf.get('ada')).toBe(1);
  });

  it('applies selectability, inheriting disabled from ancestors', () => {
    expect(isCascaderSelectable(index, node('eng'), 'leaf')).toBe(false);
    expect(isCascaderSelectable(index, node('eng'), 'any')).toBe(true);
    expect(isCascaderSelectable(index, node('cy'), 'leaf')).toBe(false);
  });

  it('searches deep by label and keyword, optionally within a branch', () => {
    expect(searchCascaderDeep(index, 'LOVE').map((item) => item.value)).toEqual(['ada']);
    expect(searchCascaderDeep(index, 'cy', { within: 'eng' })).toEqual([]);
  });

  it('flattens only the expanded branches', () => {
    expect(flattenCascaderTree(index, new Set()).map((row) => row.node.value)).toEqual([
      'eng',
      'ops',
    ]);
    expect(flattenCascaderTree(index, new Set(['eng'])).map((row) => row.node.value)).toEqual([
      'eng',
      'ada',
      'bob',
      'ops',
    ]);
  });

  it('cascades selection down and promotes a full parent', () => {
    const all = applyCascadeSelection(index, [], 'eng', true);
    expect(all.toSorted()).toEqual(['ada', 'bob', 'eng']);
    expect(applyCascadeSelection(index, all, 'ada', false)).toEqual(['bob']);
    expect(getCascaderIndeterminate(index, ['bob'])).toEqual(new Set(['eng']));
    expect(getCascaderCheckedValues(index, all, 'parent')).toEqual(['eng']);
    expect([...getCascaderCheckedValues(index, all, 'child')].toSorted()).toEqual(['ada', 'bob']);
  });

  it('collapses a path in the middle or at the start', () => {
    const path = ['a', 'b', 'c', 'd'].map((value) => ({ value, label: value }));

    expect(collapseCascaderPath(path).map((segment) => segment.type)).toEqual([
      'node',
      'ellipsis',
      'node',
      'node',
    ]);
    expect(collapseCascaderPath(path, { collapse: 'start', maxSegments: 2 }).at(0)).toMatchObject({
      type: 'ellipsis',
      hidden: path.slice(0, 2),
    });
  });

  it('merges loaded pages without mutating the base index', () => {
    const merged = mergeCascaderIndex(index, new Map([['eng', [{ value: 'di', label: 'Di' }]]]));

    expect(getCascaderPath(merged, 'di').map((item) => item.value)).toEqual(['eng', 'di']);
    expect(index.byValue.has('di')).toBe(false);
    expect(mergeCascaderIndex(index, new Map())).toBe(index);
  });

  it('reports data issues, ambiguous labels and paging rows', () => {
    const issues = findCascaderDataIssues(
      [
        { value: 'a', label: 'Same' },
        { value: 'b', label: 'Same' },
        { value: 'a', label: 'Again' },
      ],
      (item) => (item.value === 'a' ? 'b' : 'a'),
    );

    expect(issues.duplicates).toEqual(['a']);
    expect(issues.cycles).toContain('b');
    expect(
      findAmbiguousCascaderLabels([
        { value: 'x', label: 'N' },
        { value: 'y', label: 'N' },
      ]),
    ).toEqual(new Set(['x', 'y']));
    expect(getCascaderMoreParent(createCascaderMoreNode('eng'))).toBe('eng');
  });
});
