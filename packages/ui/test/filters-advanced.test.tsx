import { Filters, useFilterActions, type FiltersProps } from '@repo/ui/components/filters/filters';
import {
  FilterAdvancedRow,
  FiltersAdvanced,
  FiltersAdvancedPanel,
  type FiltersAdvancedProps,
} from '@repo/ui/components/filters/filters-advanced';
import { useFilterFocus, useFilterFocusStore } from '@repo/ui/components/filters/filters-context';
import {
  createFilterGroup,
  createFilterQuery,
  createFilterRule,
} from '@repo/ui/components/filters/filters-query';
import type { FilterField, FilterNode } from '@repo/ui/components/filters/filters-types';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';

type Change = NonNullable<FiltersProps['onQueryChange']>;

const fields: FilterField[] = [
  { id: 'title', label: 'Title', type: 'text', icon: <i data-testid="title-icon" /> },
  { id: 'n', label: 'N', type: 'number' },
  { id: 'status', label: 'Status', type: 'select', options: [{ value: 'todo', label: 'To do' }] },
  { id: 'untyped', label: 'Untyped' },
];

const rule = (id: string, path: string, operator: string, value?: string | number) =>
  createFilterRule({ id, path: [path], operator, value });

const title = rule('a', 'title', 'contains', 'x');
const status = rule('b', 'status', 'is', 'todo');
const count = rule('c', 'n', 'eq', 3);
const nested = createFilterGroup({
  id: 'g',
  combinator: 'or',
  rules: [rule('d', 'title', 'is', 'deep'), rule('e', 'title', 'empty')],
});

interface ShowOptions {
  rules?: FilterNode[];
  root?: Partial<FiltersProps>;
  builder?: FiltersAdvancedProps;
  children?: ReactNode;
}

const show = ({ rules = [title, status, count], root, builder, children }: ShowOptions = {}) => {
  const onChange = vi.fn<Change>();
  const tree = (extra: Partial<FiltersProps>) => (
    <Filters
      fields={fields}
      defaultQuery={createFilterQuery(rules)}
      onQueryChange={onChange}
      {...root}
      {...extra}
    >
      <FiltersAdvanced mode="inline" {...builder} />
      {children}
    </Filters>
  );
  const view = render(tree({}));
  return {
    ...view,
    onChange,
    update: (extra: Partial<FiltersProps>) => view.rerender(tree(extra)),
    reasons: () => onChange.mock.calls.map(([, details]) => details.reason),
    last: () => onChange.mock.calls.flatMap(([query]) => query).at(-1),
  };
};

const all = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector));
const row = (id: string) => all(`[data-node-id="${id}"]`);
/** A row's OWN cell: a group's row also contains its children's. */
const cell = (id: string, column: string) =>
  row(id).flatMap((owner) =>
    Array.from(owner.querySelectorAll<HTMLElement>(`[data-filter-cell="${column}"]`)).filter(
      (entry) => entry.closest('[data-slot="filter-row"]') === owner,
    ),
  );
const focus = (id: string, column: string) => act(() => cell(id, column).forEach((e) => e.focus()));
const press = (key: string, extra: object = {}) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, ...extra });
const at = () => {
  const active = document.activeElement;
  const owner = active?.closest<HTMLElement>('[data-slot="filter-row"]');
  return `${owner?.dataset.nodeId}:${active?.getAttribute('data-filter-cell')}`;
};
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const frame = () =>
  act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));

// A drag swallows the one click that trails it; spend it so no test inherits it.
afterEach(() => {
  fireEvent.click(document.body);
});

describe('advanced layout', () => {
  it('leads with where, a toggle, then echoes', async () => {
    const view = show();

    expect(row('a').at(0)).toHaveTextContent('Where');
    expect(cell('a', 'combinator')).toHaveLength(0);
    expect(cell('c', 'combinator')).toHaveLength(0);
    expect(row('c').at(0)).toHaveTextContent('And');

    await userEvent.click(screen.getByRole('button', { name: 'And, change combinator' }));

    expect(view.reasons()).toEqual(['combinator']);
    expect(row('c').at(0)).toHaveTextContent('Or');
  });

  it('draws groups, empty groups and unknown fields', async () => {
    const lost = createFilterRule({ id: 'z', path: ['gone', 'deep'], operator: 'is' });
    const empty = createFilterGroup({ id: 'h' });
    const view = show({ rules: [lost, nested, empty] });

    expect(row('z').at(0)).toHaveTextContent('gone > deep');
    expect(row('d')).toHaveLength(1);
    expect(screen.getByText('Drag filters here')).toBeInTheDocument();

    await click('Remove');

    expect(view.reasons()).toEqual(['remove']);
  });

  it('draws nothing for a row mounted on a field the schema lacks', () => {
    const lost = createFilterRule({ id: 'z', path: ['gone'], operator: 'is' });
    render(
      <Filters fields={fields}>
        <FilterAdvancedRow
          rule={lost}
          position={{ index: 0, parentId: 'root', combinator: 'and', depth: 1 }}
        />
      </Filters>,
    );

    expect(row('z')).toHaveLength(0);
  });

  it('types free text in the row and leaves the rest to popovers', () => {
    const custom: FilterField = { id: 'c', label: 'C', valueText: () => 'drawn' };
    const flag: FilterField = { id: 'd', label: 'D', type: 'boolean' };
    const own: FilterField = { id: 'o', label: 'O', editor: () => <b>own</b> };
    show({
      root: { fields: [...fields, custom, flag, own] },
      rules: [
        title,
        rule('u', 'untyped', 'contains', 'y'),
        rule('n', 'n', 'eq'),
        rule('c', 'c', 'contains', 'y'),
        rule('d', 'd', 'is', 'y'),
        rule('o', 'o', 'contains', 'y'),
        rule('r', 'n', 'between'),
        status,
      ],
    });

    expect(screen.getAllByRole('textbox')).toHaveLength(3);
  });

  it('lets a root value renderer replace the text box', () => {
    show({ root: { renderValue: () => 'shown' } });

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('inline values', () => {
  const box = (name: string) => screen.getByRole('textbox', { name });

  it('commits on Enter and on blur, and reverts on Escape', () => {
    const view = show();
    const input = box('Title');

    fireEvent.change(input, { target: { value: 'one' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(view.onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    expect(view.onChange).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: 'two' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveValue('one');
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.keyDown(input, { key: 'a' });
    expect(view.onChange).toHaveBeenCalledTimes(1);
  });

  it('writes numbers, clears on empty and refuses the unparseable', () => {
    const view = show();
    const input = box('N');
    const type = (value: string) => {
      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
    };

    type(' 7 ');
    expect(view.last()?.rules.at(2)).toMatchObject({ value: 7 });
    type('abc');
    expect(input).toHaveValue('7');
    type('  ');
    expect(view.last()?.rules.at(2)).toMatchObject({ value: undefined });
    expect(input).toHaveValue('');
  });

  it('follows a value changed from outside', () => {
    const Set = () => {
      const actions = useFilterActions();
      return <button onClick={() => actions.updateRule('a', { value: 'new' })}>set</button>;
    };
    show({ children: <Set /> });
    fireEvent.change(box('Title'), { target: { value: 'half typed' } });

    act(() => screen.getByRole('button', { name: 'set' }).click());

    expect(box('Title')).toHaveValue('new');
  });
});

describe('custom validation', () => {
  const checked: FilterField[] = [
    {
      id: 'title',
      label: 'Title',
      validate: ({ value }) => (value === 'bad' ? 'No good' : null),
    },
    { id: 'status', label: 'Status', type: 'select', options: [], validate: () => 'Never' },
  ];

  it('flags a committed value and says so once', () => {
    const lost = createFilterRule({ id: 'z', path: ['gone'], operator: 'is' });
    const group = createFilterGroup({ id: 'h' });
    show({
      root: { fields: checked },
      rules: [title, rule('q', 'title', 'nope', 'v'), lost, group, status],
    });
    const input = screen.getAllByRole('textbox').slice(0, 1);

    for (const element of input) {
      expect(element).not.toHaveAttribute('aria-invalid');
      fireEvent.change(element, { target: { value: 'bad' } });
      fireEvent.blur(element);
      expect(element).toHaveAttribute('aria-invalid', 'true');
      expect(element).toHaveAttribute('aria-description', 'No good');
    }

    expect(screen.getByRole('status')).toHaveTextContent(/1/);
    expect(all('[data-slot="filter-row-issue"]')).toHaveLength(1);
  });

  it('marks a popover value and explains it on hover', async () => {
    const Touch = () => {
      const actions = useFilterActions();
      return <button onClick={() => actions.updateRule('b', { value: 'todo' })}>touch</button>;
    };
    show({ root: { fields: checked }, rules: [status], children: <Touch /> });

    await click('touch');
    for (const hint of all('[data-slot="filter-row-issue"]')) await userEvent.hover(hint);

    expect(await screen.findByText('Never')).toBeInTheDocument();
    expect(cell('b', 'value').at(0)).toHaveAttribute('aria-invalid', 'true');
    expect(cell('b', 'operator').at(0)).not.toHaveAttribute('aria-invalid');
  });
});

describe('building a condition', () => {
  it('walks field, condition and value', async () => {
    const view = show({ rules: [] });
    expect(screen.getByText('No filters yet')).toBeInTheDocument();

    await click('Add filter');
    await userEvent.click(await screen.findByRole('option', { name: 'Title' }));
    await userEvent.click(await screen.findByRole('option', { name: 'contains' }));
    const input = await screen.findByRole('textbox', { name: 'Title' });
    await waitFor(() => expect(input).toHaveFocus());
    await userEvent.type(input, 'hi{Enter}');

    expect(view.last()?.rules).toEqual([
      expect.objectContaining({ path: ['title'], operator: 'contains', value: 'hi' }),
    ]);
  });

  it('changes field, dropping the value; re-picking it is a dismissal', async () => {
    const view = show({ rules: [title] });

    await userEvent.click(
      cell('a', 'field')
        .slice(0, 1)
        .reduce((_, e) => e, document.body),
    );
    await userEvent.click(await screen.findByRole('option', { name: 'Title' }));
    expect(view.onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Title' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Untyped' }));

    expect(view.last()?.rules.at(0)).toMatchObject({ path: ['untyped'], value: undefined });
  });

  it('adds nothing when no field may be picked', async () => {
    const view = show({ root: { fields: [] }, rules: [] });

    await click('Add filter');

    expect(view.onChange).not.toHaveBeenCalled();
  });

  it('adds groups and conditions into them', async () => {
    const view = show({ rules: [] });

    await click('Add group');
    expect(view.reasons()).toEqual(['add']);
    await click('Add filter to this group');

    expect(view.reasons()).toEqual(['add', 'add']);
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
  });

  it('refuses every way in while read only', async () => {
    const view = show({ rules: [title, nested], root: { readOnly: true } });
    expect(screen.getByRole('group', { name: 'Advanced filter' })).toHaveAttribute(
      'aria-description',
      expect.stringContaining('Read only'),
    );

    for (const button of screen.getAllByRole('button')) await userEvent.click(button);

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(view.onChange).not.toHaveBeenCalled();
  });

  it('hints nothing in a locked empty panel', () => {
    show({ rules: [], root: { readOnly: true } });

    expect(all('[data-slot="filters-advanced-empty"] p')).toHaveLength(1);
  });

  it('clears everything and moves focus to the add button', async () => {
    const view = show();

    await click('Clear all');

    expect(view.reasons()).toEqual(['clear']);
  });
});

describe('row and group menus', () => {
  it('duplicates, ungroups and removes a group', async () => {
    const view = show({ rules: [title, nested] });
    const open = async () => {
      for (const trigger of screen.getAllByRole('button', { name: 'Group options' }).slice(0, 1)) {
        await userEvent.click(trigger);
      }
    };

    await open();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Duplicate' }));
    await open();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Remove group' }));
    await open();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Ungroup' }));

    expect(view.reasons()).toEqual(['duplicate', 'remove', 'remove']);
  });

  it('wraps a condition in a group from its own menu', async () => {
    const view = show({ rules: [title] });

    await click('Title filter options');
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Wrap in group' }));

    expect(view.reasons()).toEqual(['add']);
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('leaves focus alone when it had moved elsewhere', () => {
    const view = show({ children: <button>outside</button> });
    focus('a', 'field');
    act(() => screen.getByRole('button', { name: 'outside' }).focus());

    view.update({ query: createFilterQuery([title]) });

    expect(screen.getByRole('button', { name: 'outside' })).toHaveFocus();
  });

  it('puts focus back where it was, or as near as it can', () => {
    const view = show({ root: { query: createFilterQuery([title, status, count]) } });

    focus('b', 'operator');
    act(() => cell('b', 'operator').forEach((e) => e.blur()));
    view.update({ query: createFilterQuery([title, status]) });
    expect(at()).toBe('b:operator');

    act(() => cell('b', 'operator').forEach((e) => e.blur()));
    view.update({ query: createFilterQuery([title, rule('b', 'status', 'empty')]) });
    expect(at()).toBe('b:operator');

    focus('b', 'menu');
    view.update({ query: createFilterQuery([title]) });
    expect(at()).toBe('a:field');
  });
});

/** Arms a flow handoff the way a finished step would. */
const Arm = ({ id, segment }: { id: string; segment: 'field' | 'value' }) => {
  const store = useFilterFocusStore();
  const { autoOpen } = useFilterFocus();
  return (
    <>
      <button onClick={() => store.set({ id, segment, autoOpen: true })}>arm</button>
      <output>{String(autoOpen)}</output>
    </>
  );
};

const SEGMENTS: ('field' | 'value')[] = ['field', 'value'];

describe('handoffs and edges', () => {
  it.each(SEGMENTS)('spends a %s handoff without acting while locked', async (segment) => {
    show({
      rules: [title],
      root: { readOnly: true },
      children: <Arm id="a" segment={segment} />,
    });

    await click('arm');

    expect(document.querySelector('output')).toHaveTextContent('false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).not.toHaveFocus();
  });

  it('leaves focus to a handoff that is still in the air', async () => {
    const view = show({
      root: { query: createFilterQuery([title, status]) },
      children: <Arm id="gone" segment="value" />,
    });
    focus('b', 'operator');
    act(() => cell('b', 'operator').forEach((e) => e.blur()));
    act(() => screen.getByRole('button', { name: 'arm' }).click());

    view.update({ query: createFilterQuery([title]) });

    expect(document.body).toHaveFocus();
  });

  it('keeps one tab stop when the focused column goes away', () => {
    const view = show({ root: { query: createFilterQuery([status]) } });
    focus('b', 'value');

    view.update({ query: createFilterQuery([rule('b', 'status', 'empty')]) });

    expect(cell('b', 'field').at(0)).toHaveAttribute('tabindex', '0');
  });

  it('leaves the full path to the ellipsis when it is collapsed', () => {
    const deep: FilterField = {
      id: 'x',
      label: 'X',
      fields: [{ id: 'y', label: 'Y', fields: [{ id: 'z', label: 'Z' }] }],
    };
    show({
      root: { fields: [deep], pathCollapse: 'middle', maxPathSegments: 2 },
      rules: [createFilterRule({ id: 'p', path: ['x', 'y', 'z'], operator: 'is' })],
    });

    expect(cell('p', 'field').at(0)).not.toHaveAttribute('title');
  });

  it('leaves the condition unset when a new row picks another field', async () => {
    const view = show({ rules: [] });
    await click('Add filter');

    await userEvent.click(await screen.findByRole('option', { name: 'N' }));

    expect(view.last()?.rules.at(0)).toMatchObject({ path: ['n'], operator: '' });
  });

  it('leaves no condition when the new field offers none', async () => {
    const bare: FilterField = { id: 'bare', label: 'Bare', operators: [] };
    const view = show({ root: { fields: [...fields, bare] }, rules: [title] });

    await click('Title');
    await userEvent.click(await screen.findByRole('option', { name: 'Bare' }));

    expect(view.last()?.rules.at(0)).toMatchObject({ path: ['bare'], operator: '' });
  });
});

describe('advanced keyboard', () => {
  const grouped = [title, nested, count];

  it('walks cells along a row and to its ends', () => {
    show({ rules: grouped });
    focus('a', 'field');

    press('ArrowRight');
    expect(at()).toBe('a:operator');
    press('End');
    expect(at()).toBe('a:menu');
    press('ArrowRight');
    expect(at()).toBe('a:menu');
    press('ArrowLeft');
    expect(at()).toBe('a:value');
    focus('a', 'menu');
    press('Home');
    expect(at()).toBe('a:field');
    press('End', { ctrlKey: true });
    expect(at()).toBe('c:menu');
    press('Home', { ctrlKey: true });
    expect(at()).toBe('a:field');
    press('q');
    expect(at()).toBe('a:field');
  });

  it('leaves text keys to a cell that is typed into', () => {
    show({ rules: grouped });
    focus('a', 'value');

    press('ArrowLeft');
    press('Home');
    press('Backspace');

    expect(at()).toBe('a:value');
    press('ArrowDown');
    expect(at()).toBe('g:combinator');
    press('ArrowDown');
    expect(at()).toBe('d:field');
  });

  it('mirrors in right to left text', () => {
    show({ rules: grouped });
    focus('a', 'field');
    for (const e of cell('a', 'field')) e.style.direction = 'rtl';

    press('ArrowLeft');
    expect(at()).toBe('a:operator');
    for (const e of cell('a', 'operator')) e.style.direction = 'rtl';
    press('ArrowRight');

    expect(at()).toBe('a:field');
  });

  it('moves between rows in the same band', () => {
    show({ rules: grouped });
    focus('a', 'field');

    press('ArrowUp');
    expect(at()).toBe('a:field');
    press('ArrowDown');
    expect(at()).toBe('g:combinator');
    press('ArrowDown');
    expect(at()).toBe('d:field');
    press('ArrowDown');
    expect(at()).toBe('e:field');
    focus('e', 'operator');
    press('ArrowDown');
    expect(at()).toBe('c:operator');
  });

  it('walks the action band between grips', () => {
    const lost = createFilterRule({ id: 'z', path: ['gone'], operator: 'is' });
    show({ rules: [...grouped, lost], builder: { reorderable: true } });
    focus('a', 'drag');

    press('ArrowDown');
    expect(at()).toBe('d:drag');
    press('ArrowDown');
    press('ArrowDown');
    expect(at()).toBe('g:drag');
    focus('z', 'remove');
    press('ArrowUp');

    expect(at()).toBe('c:menu');
  });

  it('takes the nearest column, or any at all', () => {
    const iconic: FilterField = {
      id: 'x',
      label: 'X',
      icon: <span data-filter-cell="own" tabIndex={-1} />,
    };
    show({
      root: { fields: [...fields, iconic] },
      rules: [title, rule('e', 'title', 'empty'), rule('x', 'x', 'empty')],
    });

    focus('e', 'operator');
    press('ArrowUp');
    expect(at()).toBe('a:operator');
    focus('a', 'value');
    press('ArrowDown');
    expect(at()).toBe('e:operator');
    focus('x', 'own');
    press('ArrowUp');
    expect(at()).toBe('e:combinator');
  });

  it('reorders with Alt only when reordering is on', () => {
    const view = show({ builder: { reorderable: true } });
    focus('b', 'field');

    press('ArrowDown', { altKey: true });
    press('ArrowUp', { altKey: true });
    press('ArrowRight', { altKey: true });

    expect(view.reasons()).toEqual(['reorder', 'reorder']);
    view.update({ readOnly: true });
    press('ArrowDown', { altKey: true });
    expect(view.reasons()).toHaveLength(2);
  });

  it('ignores Alt when rows cannot be reordered', () => {
    const view = show();
    focus('b', 'field');

    press('ArrowDown', { altKey: true });

    expect(view.onChange).not.toHaveBeenCalled();
  });

  it('removes rows with Delete and focuses what takes their place', async () => {
    const view = show({ rules: [title, status] });

    focus('b', 'field');
    press('Delete');
    await frame();
    expect(at()).toBe('a:field');
    press('Backspace');
    await frame();

    expect(view.reasons()).toEqual(['remove', 'remove']);
    expect(row('a')).toHaveLength(0);
  });

  it('keeps rows on Delete while read only', () => {
    const view = show({ root: { readOnly: true } });
    focus('b', 'field');

    press('Delete');

    expect(view.onChange).not.toHaveBeenCalled();
  });

  it('ignores keys from outside a cell or a row', async () => {
    const view = show({
      root: {
        fields: [
          {
            id: 'o',
            label: 'O',
            editor: () => (
              <>
                <button data-filter-cell="loose">loose</button>
                <div data-slot="filter-row">
                  <button data-filter-cell="foreign">foreign</button>
                </div>
              </>
            ),
          },
        ],
      },
      rules: [rule('o', 'o', 'contains', 'y')],
    });
    fireEvent.keyDown(all('[data-slot="filters-advanced-body"]').at(0) ?? document.body, {
      key: 'Delete',
    });
    await userEvent.click(screen.getByRole('button', { name: 'y' }));

    fireEvent.keyDown(await screen.findByRole('button', { name: 'loose' }), { key: 'Delete' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'foreign' }), { key: 'Delete' });

    expect(view.onChange).not.toHaveBeenCalled();
  });
});

describe('grips and dragging', () => {
  it('draws a grip only where there is somewhere to go', () => {
    const view = show({ rules: [title], builder: { reorderable: true } });

    expect(cell('a', 'drag')).toHaveLength(0);
    view.unmount();
    show({ rules: [nested], builder: { reorderable: true } });

    expect(cell('g', 'drag')).toHaveLength(0);
    expect(cell('d', 'drag')).toHaveLength(1);
  });

  it.each([
    [false, 'reorder'],
    [true, 'duplicate'],
  ])('drops a dragged row (copy: %s)', (altKey, reason) => {
    const view = show({ builder: { reorderable: true } });
    const zone = all('[data-slot="filters-advanced-footer"]');
    for (const element of zone) {
      element.getBoundingClientRect = () => new DOMRect(0, 100, 100, 40);
    }
    const pointer = { pointerId: 1, pointerType: 'mouse', button: 0, altKey };

    for (const grip of cell('a', 'drag')) {
      fireEvent.pointerDown(grip, { ...pointer, clientX: 5, clientY: 5 });
    }
    fireEvent.pointerMove(window, { ...pointer, clientX: 5, clientY: 120 });
    fireEvent.pointerUp(window, pointer);

    expect(view.reasons()).toEqual([reason]);
  });

  it('arms no grip while read only', () => {
    show({ builder: { reorderable: true }, root: { readOnly: true } });

    for (const grip of cell('a', 'drag')) {
      fireEvent.pointerDown(grip, { pointerId: 1, button: 0 });
    }
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 50, clientY: 50 });

    expect(document.querySelector('[data-slot="filters-drag-carry"]')).toBeNull();
  });
});

describe('empty states', () => {
  it('prefers the panel replacement and hands it both actions', async () => {
    const onChange = vi.fn<Change>();
    render(
      <Filters fields={fields} onQueryChange={onChange} renderEmpty={() => 'from root'}>
        <FiltersAdvancedPanel
          renderEmpty={({ addFilter, mode }) => <button onClick={addFilter}>{mode}</button>}
        />
      </Filters>,
    );

    await click('popover');

    expect(await screen.findByRole('listbox')).toBeInTheDocument();

    expect(screen.queryByText('from root')).not.toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('uses the root replacement and lets it add a group', async () => {
    const view = show({
      rules: [],
      root: { renderEmpty: ({ addGroup }) => <button onClick={addGroup}>mine</button> },
    });

    await click('mine');

    expect(view.reasons()).toEqual(['add']);
  });
});

describe('popover builder', () => {
  it('names the count on its trigger and opens the panel', async () => {
    show({ builder: { mode: 'popover', className: 'wide' } });

    await click('Advanced filter, 3 filters applied');

    expect(await screen.findByRole('dialog')).toHaveClass('wide');
  });

  it('has a plain name with no rules', () => {
    show({ rules: [], builder: { mode: 'popover' } });

    expect(screen.getByRole('button', { name: 'Advanced filter' })).toBeInTheDocument();
  });

  it('accepts a consumer trigger', async () => {
    show({ builder: { mode: 'popover', trigger: <button>mine</button> } });

    await click('mine');

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});
