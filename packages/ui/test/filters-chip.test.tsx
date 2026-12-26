import { DropdownMenu, DropdownMenuContent } from '@repo/ui/components/dropdown-menu';
import {
  FilterRuleMenuItems,
  Filters,
  FiltersBuilder,
  FilterValuePopover,
  useFilterActions,
  type FiltersProps,
} from '@repo/ui/components/filters/filters';
import { FiltersRow } from '@repo/ui/components/filters/filters';
import { FilterMoveToMenuItems } from '@repo/ui/components/filters/filters-chip';
import {
  FilterReorderProvider,
  useFilterChipAutoOpen,
  useFilterChipFocused,
  useFilterFocus,
  useFilterFocusEmpty,
  useFilterFocusStore,
  useFilterRender,
  useFilterRowPending,
  useFilterSegmentFocus,
  useFilterTouched,
} from '@repo/ui/components/filters/filters-context';
import {
  createFilterGroup,
  createFilterQuery,
  createFilterRule,
} from '@repo/ui/components/filters/filters-query';
import type {
  FilterField,
  FilterOperator,
  FilterQuery,
} from '@repo/ui/components/filters/filters-types';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';

type Change = NonNullable<FiltersProps['onQueryChange']>;

const fields: FilterField[] = [
  { id: 'title', label: 'Title', type: 'text', icon: <i data-testid="title-icon" /> },
  {
    id: 'status',
    label: 'Status',
    type: 'select',
    options: [
      { value: 'todo', label: 'To do', icon: <i data-testid="todo-icon" /> },
      { value: 'done', label: 'Done' },
    ],
  },
  { id: 'n', label: 'N', type: 'number' },
  { id: 'flag', label: 'Flag', type: 'boolean' },
  {
    id: 'company',
    label: 'Company',
    fields: [
      {
        id: 'team',
        label: 'Team',
        fields: [{ id: 'lead', label: 'Lead', type: 'text' }],
      },
    ],
  },
];

type Rule = Parameters<typeof createFilterRule>[0];

const show = (rules: Rule[], props: Partial<FiltersProps> = {}) => {
  const onChange = vi.fn<Change>();
  const view = render(
    <Filters
      fields={fields}
      defaultQuery={createFilterQuery(rules.map((rule) => createFilterRule(rule)))}
      onQueryChange={onChange}
      {...props}
    />,
  );
  return { ...view, onChange };
};

const chipNames = () =>
  screen.getAllByRole('group').map((group) => group.getAttribute('aria-label'));

const lastRule = (onChange: ReturnType<typeof vi.fn<Change>>) =>
  onChange.mock.calls.flatMap(([query]) => query.rules).at(-1);

describe('how a chip reads', () => {
  it.each<[string, Rule, string]>([
    [
      'a range',
      { id: 'r', path: ['n'], operator: 'between', value: [1, 9] },
      'N is between 1 to 9',
    ],
    [
      'a range with a missing bound',
      { id: 'r', path: ['n'], operator: 'between', value: [undefined, 9] },
      'N is between  to 9',
    ],
    [
      'a range with no upper bound',
      { id: 'r', path: ['n'], operator: 'between', value: [1] },
      'N is between 1 to ',
    ],
    [
      'an empty list',
      { id: 'r', path: ['status'], operator: 'is_any_of', value: [] },
      'Status is any of no value',
    ],
    [
      'one listed option',
      { id: 'r', path: ['status'], operator: 'is_any_of', value: ['done'] },
      'Status is any of Done',
    ],
    [
      'one listed unknown value',
      { id: 'r', path: ['status'], operator: 'is_any_of', value: ['lost'] },
      'Status is any of lost',
    ],
    ['true', { id: 'r', path: ['flag'], operator: 'is', value: true }, 'Flag is True'],
    ['false', { id: 'r', path: ['flag'], operator: 'is', value: false }, 'Flag is False'],
    [
      'a negated rule',
      { id: 'r', path: ['title'], operator: 'is', value: 'x', negated: true },
      'Title not is x',
    ],
    ['an unknown operator', { id: 'r', path: ['title'], operator: 'like' }, 'Title like no value'],
    ['a valueless operator', { id: 'r', path: ['title'], operator: 'empty' }, 'Title is empty'],
    [
      'no condition',
      { id: 'r', path: ['title'], operator: '' },
      'Title Select condition, incomplete filter',
    ],
  ])('names %s', (_what, rule, name) => {
    show([rule]);

    expect(chipNames()).toContain(name.trim());
  });

  it('shows the icon of a single picked option', () => {
    show([{ id: 'r', path: ['status'], operator: 'is', value: 'todo' }]);

    expect(screen.getByTestId('todo-icon')).toBeInTheDocument();
  });

  it('lets the field and then the root word the value', () => {
    const custom: FilterField = {
      id: 'c',
      label: 'C',
      valueText: ({ values, options }) => `${values.length}/${options.length}`,
      renderValue: () => <b>drawn by field</b>,
    };
    const rule = { id: 'r', path: ['c'], operator: 'custom', value: ['a', 'b'] };
    const { unmount } = show([rule], { fields: [custom] });
    expect(screen.getByRole('group', { name: 'C custom 2/0' })).toHaveTextContent('drawn by field');
    unmount();

    show([rule], { fields: [custom], renderValue: () => <b>drawn by root</b> });

    expect(screen.getByRole('group')).toHaveTextContent('drawn by root');
  });

  it('spells out a multiple pick for the pointer', () => {
    show([{ id: 'r', path: ['status'], operator: 'is_any_of', value: ['todo', 'lost'] }]);

    expect(screen.getByRole('button', { name: '2 selected' })).toHaveAttribute(
      'title',
      '2 selected: To do, lost',
    );
  });

  it('names a locked value in full', () => {
    show([{ id: 'r', path: ['status'], operator: 'is_any_of', value: ['todo', 'done'] }], {
      readOnly: true,
    });

    expect(screen.getByRole('button', { name: '2 selected: To do, Done' })).toBeInTheDocument();
  });

  it('collapses a deep path and keeps the whole of it in the name', async () => {
    show([{ id: 'r', path: ['company', 'team', 'lead'], operator: 'is', value: 'x' }], {
      pathCollapse: 'middle',
      maxPathSegments: 2,
    });
    const chip = screen.getByRole('group', { name: 'Company > Team > Lead is x' });

    await userEvent.hover(screen.getByText('...'));

    expect(await screen.findAllByText('Company > Team > Lead')).not.toHaveLength(0);
    expect(chip.firstChild).not.toHaveAttribute('title');
    expect(chip.firstChild).toHaveTextContent('Company...Lead');
  });
});

describe('chip focus', () => {
  it('claims the tab stop for whichever chip receives focus', () => {
    const rules = [
      { id: 'a', path: ['title'], operator: 'is', value: 'x' },
      { id: 'b', path: ['gone'], operator: 'is', value: 'x' },
    ];
    show(rules);
    const [first, second] = screen.getAllByRole('group');
    expect([first?.tabIndex, second?.tabIndex]).toEqual([0, -1]);

    act(() => second?.focus());
    expect([first?.tabIndex, second?.tabIndex]).toEqual([-1, 0]);
    act(() => second?.blur());
    act(() => second?.focus());
    act(() => first?.focus());
    act(() => first?.blur());
    act(() => first?.focus());

    expect([first?.tabIndex, second?.tabIndex]).toEqual([0, -1]);
  });

  it('removes a chip whose field the schema lost, unless locked', async () => {
    const rule = { id: 'b', path: ['gone', 'deep'], operator: 'is' };
    const { onChange, unmount } = show([rule]);
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    unmount();

    show([rule], { disabled: true });

    expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
  });
});

describe('chip menu', () => {
  const rule = { id: 'a', path: ['title'], operator: 'is', value: 'x' };
  const open = () => userEvent.click(screen.getByRole('button', { name: 'Title filter options' }));

  it('duplicates and negates', async () => {
    const { onChange } = show([rule]);
    await open();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Duplicate' }));
    for (const kebab of screen
      .getAllByRole('button', { name: 'Title filter options' })
      .slice(0, 1)) {
      await userEvent.click(kebab);
    }
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Negate' }));

    expect(onChange.mock.calls.map(([, details]) => details.reason)).toEqual([
      'duplicate',
      'negate',
    ]);
  });

  it('offers the advanced editor when the consumer does', async () => {
    const onConvertToAdvanced = vi.fn();
    show([rule], { onConvertToAdvanced });
    await open();

    await userEvent.click(await screen.findByRole('menuitem', { name: 'Advanced editor' }));

    expect(onConvertToAdvanced).toHaveBeenCalled();
  });

  it('refuses to open while read only', async () => {
    show([rule], { readOnly: true });

    await open();
    screen.getByRole('button', { name: 'Title filter options' }).focus();
    await userEvent.keyboard('{Enter}{ArrowDown} ');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  const inMenu = (children: ReactNode) => (
    <DropdownMenu open>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
  const deep = createFilterGroup({
    id: 'inner',
    rules: [createFilterRule({ id: 'c', path: ['title'], operator: 'is' })],
  });
  const nested = createFilterQuery([
    createFilterRule(rule),
    createFilterGroup({ id: 'outer', rules: [createFilterRule({ ...rule, id: 'b' }), deep] }),
    createFilterGroup({ id: 'last' }),
  ]);
  const compose = (
    query: FilterQuery,
    children: ReactNode,
    props: Partial<FiltersProps> = {},
    reorderable = true,
  ) => {
    const onChange = vi.fn<Change>();
    render(
      <Filters fields={fields} defaultQuery={query} onQueryChange={onChange} {...props}>
        <FilterReorderProvider value={reorderable}>{inMenu(children)}</FilterReorderProvider>
      </Filters>,
    );
    return onChange;
  };
  const items = () => screen.queryAllByRole('menuitem').map((item) => item.textContent);

  it('lists every other group in document order', async () => {
    const onChange = compose(nested, <FilterMoveToMenuItems nodeId="c" />);
    expect(items()).toEqual(['Move to top', 'Move to group 1', 'Move to group 3']);

    await userEvent.click(screen.getByRole('menuitem', { name: 'Move to top' }));

    expect(onChange.mock.calls.flatMap(([query]) => query.rules)).toHaveLength(4);
  });

  it('never offers a group itself or what it holds', () => {
    compose(nested, <FilterMoveToMenuItems nodeId="outer" />);

    expect(items()).toEqual(['Move to group 3']);
  });

  it.each([
    ['the root', 'root', true],
    ['an unknown node', 'nope', true],
    ['a bar without reordering', 'c', false],
  ])('offers no destination for %s', (_what, id, reorderable) => {
    compose(nested, <FilterMoveToMenuItems nodeId={id} />, {}, reorderable);

    expect(items()).toEqual([]);
  });

  it('offers nothing when there is nowhere to go', () => {
    compose(createFilterQuery([createFilterRule(rule)]), <FilterMoveToMenuItems nodeId="a" />);

    expect(items()).toEqual([]);
  });

  it('wraps a condition in a group where grouping is allowed', async () => {
    const onChange = compose(nested, <FilterRuleMenuItems ruleId="a" allowGrouping />, {
      onConvertToAdvanced: () => {},
      variant: 'advanced',
    });
    expect(items()).not.toContain('Advanced editor');

    await userEvent.click(screen.getByRole('menuitem', { name: 'Wrap in group' }));

    expect(onChange.mock.calls.map(([, details]) => details.reason)).toEqual(['add']);
  });
});

describe('operator and value popovers', () => {
  it('builds a rule: condition first, then the value editor opens', async () => {
    const { onChange } = show([{ id: 'a', path: ['title'], operator: '' }]);

    await userEvent.click(screen.getByRole('button', { name: 'Select condition' }));
    await userEvent.click(await screen.findByRole('option', { name: 'contains' }));

    expect(lastRule(onChange)).toMatchObject({ operator: 'contains' });
    await userEvent.type(await screen.findByRole('textbox', { name: 'Title' }), 'z{Enter}');
    expect(lastRule(onChange)).toMatchObject({ value: 'z' });
    await waitFor(() => expect(screen.queryByRole('textbox')).not.toBeInTheDocument());
  });

  it('closes without a second step for a valueless condition', async () => {
    show([{ id: 'a', path: ['title'], operator: '' }]);

    await userEvent.click(screen.getByRole('button', { name: 'Select condition' }));
    await userEvent.click(await screen.findByRole('option', { name: 'is empty' }));

    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('spends no handoff when the menu is dismissed', async () => {
    show([{ id: 'a', path: ['title'], operator: 'is', value: 'x' }]);

    await userEvent.click(screen.getByRole('button', { name: 'is' }));
    await screen.findByRole('listbox');
    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('clears the condition when an operator with an empty value is picked', async () => {
    const operators: FilterOperator[] = [{ value: '', label: 'anything' }];
    const { onChange } = show([{ id: 'a', path: ['o'], operator: '' }], {
      fields: [{ id: 'o', label: 'O', operators }],
    });

    await userEvent.click(screen.getByRole('button', { name: 'Select condition' }));
    await userEvent.click(await screen.findByRole('option', { name: 'anything' }));

    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(['is', 'x'])('will not open the %s segment while read only', async (name) => {
    show([{ id: 'a', path: ['title'], operator: 'is', value: 'x' }], { readOnly: true });

    await userEvent.click(screen.getByRole('button', { name }));

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('dismisses an amended value with Escape and reseeds it on reopening', async () => {
    const { onChange } = show([{ id: 'a', path: ['title'], operator: 'is', value: 'x' }]);
    await userEvent.click(screen.getByRole('button', { name: 'x' }));
    await userEvent.type(await screen.findByDisplayValue('x'), 'yz{Escape}');
    await waitFor(() => expect(screen.queryByRole('textbox')).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: 'x' }));

    expect(await screen.findByRole('textbox')).toHaveValue('x');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('commits the draft of a consumer editor that commits nothing itself', async () => {
    const custom: FilterField = {
      id: 'c',
      label: 'C',
      editor: ({ onValueChange, commit, back }) => (
        <>
          <button onClick={() => onValueChange('drafted')}>draft</button>
          <button onClick={() => commit(undefined, { close: false })}>keep</button>
          <button onClick={back}>back</button>
        </>
      ),
    };
    const { onChange } = show([{ id: 'a', path: ['c'], operator: 'is', value: 'x' }], {
      fields: [custom],
    });
    await userEvent.click(screen.getByRole('button', { name: 'x' }));

    await userEvent.click(await screen.findByRole('button', { name: 'draft' }));
    await userEvent.click(screen.getByRole('button', { name: 'keep' }));
    expect(lastRule(onChange)).toMatchObject({ value: 'drafted' });
    await userEvent.click(screen.getByRole('button', { name: 'back' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'keep' })).not.toBeInTheDocument(),
    );
  });

  it('draws an inert trigger when no editor applies', () => {
    const rule = createFilterRule({ id: 'a', path: ['title'], operator: 'empty' });
    render(
      <Filters fields={fields} defaultQuery={createFilterQuery([rule])} readOnly>
        <FilterValuePopover
          rule={rule}
          field={{ id: 'title', label: 'Title' }}
          operator={undefined}
          trigger={<button type="button">inert</button>}
        />
      </Filters>,
    );

    expect(screen.getByRole('button', { name: 'inert' })).toHaveAttribute('aria-disabled', 'true');
  });

  it.each(['operator', 'value'])(
    'spends an armed %s handoff without opening while locked',
    (segment) => {
      const Arm = () => {
        const store = useFilterFocusStore();
        const armed = useFilterFocus();
        return (
          <>
            <button
              onClick={() =>
                store.set({
                  id: 'a',
                  segment: segment === 'value' ? 'value' : 'operator',
                  autoOpen: true,
                })
              }
            >
              arm
            </button>
            <output>{String(armed.autoOpen)}</output>
          </>
        );
      };
      const rule = createFilterRule({ id: 'a', path: ['title'], operator: 'is', value: 'x' });
      render(
        <Filters fields={fields} defaultQuery={createFilterQuery([rule])} readOnly>
          <FiltersChips />
          <Arm />
        </Filters>,
      );

      act(() => screen.getByRole('button', { name: 'arm' }).click());

      expect(document.querySelector('output')).toHaveTextContent('false');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    },
  );

  it('does not hand on a step when the chip is deleted mid flow', async () => {
    const Remove = () => {
      const actions = useFilterActions();
      return <button onClick={() => actions.removeNode('a')}>drop</button>;
    };
    const rule = createFilterRule({ id: 'a', path: ['title'], operator: '' });
    render(
      <Filters fields={fields} defaultQuery={createFilterQuery([rule])}>
        <FiltersChips />
        <Remove />
      </Filters>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Select condition' }));
    await screen.findByRole('listbox');

    act(() => screen.getByRole('button', { name: 'drop', hidden: true }).click());

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('add filter popover', () => {
  const open = async () => {
    await userEvent.click(screen.getByRole('button', { name: /add filter/i }));
    return screen.findByRole('listbox');
  };

  it('browses into a branch, searches, and adds the leaf', async () => {
    const { onChange } = show([]);
    await open();

    await userEvent.click(screen.getByRole('option', { name: /company/i }));
    await userEvent.click(await screen.findByRole('option', { name: /team/i }));
    await userEvent.type(screen.getByRole('combobox'), 'lea');
    await userEvent.click(await screen.findByRole('option', { name: /lead/i }));

    expect(lastRule(onChange)).toMatchObject({ path: ['company', 'team', 'lead'] });
  });

  it('closes on Escape and reopens fading normally after a commit', async () => {
    show([]);
    await open();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

    await open();
    await userEvent.click(screen.getByRole('option', { name: /^n$/i }));
    await userEvent.keyboard('{Escape}');
    await open();

    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('accepts a consumer trigger', async () => {
    show([], { trigger: <button type="button">mine</button> });

    await userEvent.click(screen.getByRole('button', { name: 'mine' }));

    expect(await screen.findByRole('listbox')).toBeInTheDocument();
  });

  it('separates the breadcrumb with a slash when the separator is blank', async () => {
    show([], { labels: { pathSeparator: ' ' }, fieldPickerClassName: 'picker' });
    await open();

    await userEvent.type(screen.getByRole('combobox'), 'lea');

    expect(await screen.findByRole('option', { name: /lead/i })).toHaveTextContent('/');
  });

  it('adds no rule for a field without an id', async () => {
    const onChange = vi.fn<Change>();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<Filters fields={[{ id: '', label: 'Nameless' }]} onQueryChange={onChange} />);
    await open();

    await userEvent.click(screen.getByRole('option', { name: 'Nameless' }));

    expect(onChange).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('can be placed by a consumer composing the bar', async () => {
    render(
      <Filters fields={fields}>
        <FiltersBuilder className="mine" />
      </Filters>,
    );

    await open();

    expect(screen.getByRole('dialog')).toHaveClass('mine');
  });
});

describe('row state hooks outside a root', () => {
  it('report nothing focused, pending or touched', () => {
    const useAll = () => ({
      pending: useFilterRowPending('a'),
      touched: useFilterTouched('a'),
      focused: useFilterChipFocused('a'),
      empty: useFilterFocusEmpty(),
      segment: useFilterSegmentFocus('a'),
      auto: useFilterChipAutoOpen('a'),
      render: useFilterRender(),
    });
    const expected = {
      pending: false,
      touched: false,
      focused: false,
      empty: true,
      segment: null,
      auto: null,
      render: {},
    };

    expect(renderHook(useAll).result.current).toEqual(expected);

    const Server = () => <p>{JSON.stringify(useAll())}</p>;
    expect(renderToString(<Server />)).toContain('&quot;pending&quot;:false');
  });
});

/** The default chip row, for tests that also need a probe beside it. */
function FiltersChips() {
  return <FiltersRow />;
}
