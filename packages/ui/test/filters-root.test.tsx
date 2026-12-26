import {
  Filters,
  useFilterActions,
  useFilterState,
  type FiltersProps,
} from '@repo/ui/components/filters/filters';
import { FiltersRow } from '@repo/ui/components/filters/filters';
import {
  useFilterFocus,
  type FilterActionsContextValue,
} from '@repo/ui/components/filters/filters-context';
import {
  createFilterGroup,
  createFilterQuery,
  createFilterRule,
} from '@repo/ui/components/filters/filters-query';
import type { FilterField, FilterQuery } from '@repo/ui/components/filters/filters-types';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';

const fields: FilterField[] = [
  { id: 'title', label: 'Title', type: 'text' },
  {
    id: 'status',
    label: 'Status',
    type: 'select',
    options: [{ value: 'todo', label: 'To do' }],
  },
];

const a = createFilterRule({ id: 'a', path: ['title'], operator: 'contains', value: 'x' });
const b = createFilterRule({ id: 'b', path: ['status'], operator: 'is', value: 'todo' });
const c = createFilterRule({ id: 'c', path: ['title'], operator: '' });
const group = createFilterGroup({ id: 'g', combinator: 'or', rules: [c] });
const seed = createFilterQuery([a, b, group]);

type Change = NonNullable<FiltersProps['onQueryChange']>;

/** Hands the public actions and state of a root to the test. */
const setup = (props: Partial<FiltersProps> = {}) => {
  const seen: { actions: FilterActionsContextValue[]; queries: FilterQuery[] } = {
    actions: [],
    queries: [],
  };
  const announcements: string[] = [];
  const Probe = () => {
    const actions = useFilterActions();
    const state = useFilterState();
    seen.actions.push(actions);
    seen.queries.push(state.query);
    return <output>{state.announcement}</output>;
  };
  const onChange = vi.fn<Change>();
  const tree = (extra: Partial<FiltersProps>) => (
    <Filters fields={fields} defaultQuery={seed} onQueryChange={onChange} {...props} {...extra}>
      <Probe />
    </Filters>
  );
  const view = render(tree({}));
  const run = (use: (actions: FilterActionsContextValue) => void) => {
    act(() => seen.actions.slice(-1).forEach(use));
    announcements.push(document.querySelector('output')?.textContent ?? '');
  };
  return {
    run,
    onChange,
    update: (extra: Partial<FiltersProps>) => view.rerender(tree(extra)),
    actions: () => seen.actions.slice(-1),
    query: () => seen.queries.slice(-1).at(0),
    said: () => document.querySelector('output')?.textContent,
    ids: () => seen.queries.slice(-1).flatMap((query) => query.rules.map((node) => node.id)),
    reasons: () => onChange.mock.calls.map(([, details]) => details.reason),
  };
};

describe('filters actions', () => {
  it('refuses to work outside a root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => renderHook(() => useFilterActions())).toThrow('inside <Filters>');
    expect(() => renderHook(() => useFilterState())).toThrow('inside <Filters>');
    vi.restoreAllMocks();
  });

  it('adds groups and rules and announces each', () => {
    const bar = setup();
    const ids: string[] = [];

    bar.run((actions) => ids.push(actions.addGroup()));
    expect(bar.said()).toBe('Group added');
    bar.run((actions) => actions.addRule({ ...a, id: 'd' }, ids.at(0)));

    expect(bar.said()).toBe('4 filters applied');
    expect(bar.reasons()).toEqual(['add', 'add']);
  });

  it('publishes nothing for a parent that does not exist', () => {
    const bar = setup();

    bar.run((actions) => actions.addRule({ ...a, id: 'd' }, 'missing'));

    expect(bar.onChange).not.toHaveBeenCalled();
  });

  it('removes, duplicates, wraps, unwraps and copies', () => {
    const bar = setup();

    bar.run((actions) => actions.removeNode('a'));
    expect(bar.said()).toBe('2 filters applied');
    bar.run((actions) => actions.duplicateNode('b'));
    expect(bar.said()).toBe('3 filters applied');
    bar.run((actions) => actions.wrapNodeInGroup('b'));
    expect(bar.said()).toBe('Group added');
    bar.run((actions) => actions.unwrapGroup('g'));
    expect(bar.said()).toBe('Group removed');
    bar.run((actions) => actions.copyNodeTo('c', 'root', 0));
    expect(bar.said()).toBe('4 filters applied');
    bar.run((actions) => actions.wrapNodeInGroup('c', 'and'));

    expect(bar.reasons()).toEqual(['remove', 'duplicate', 'add', 'remove', 'duplicate', 'add']);
  });

  it('says a whole group was removed', () => {
    const bar = setup();

    bar.run((actions) => actions.removeNode('g'));

    expect(bar.said()).toBe('Group removed');
  });

  it('negates by inverse, by flag, and leaves unknown rules alone', () => {
    const lost = createFilterRule({ id: 'z', path: ['gone'], operator: 'is' });
    const bar = setup({ defaultQuery: createFilterQuery([a, c, lost]) });

    bar.run((actions) => actions.negateRule('a'));
    bar.run((actions) => actions.negateRule('c'));
    bar.run((actions) => actions.negateRule('z'));
    bar.run((actions) => actions.negateRule('missing'));

    expect(bar.query()?.rules.slice(0, 2)).toEqual([
      expect.objectContaining({ operator: 'not_contains', negated: undefined }),
      expect.objectContaining({ operator: '', negated: true }),
    ]);
    expect(bar.reasons()).toEqual(['negate', 'negate']);
  });

  it('announces where a moved node landed', () => {
    const bar = setup();

    bar.run((actions) => actions.moveNode('a', 1));
    expect(bar.said()).toBe('Title moved to position 2 of 3');
    bar.run((actions) => actions.moveNode('g', -1));
    expect(bar.said()).toBe('Any of the following are true... moved to position 2 of 3');
    bar.run((actions) => actions.toggleCombinator('g'));
    bar.run((actions) => actions.moveNode('g', 1));
    expect(bar.said()).toBe('All of the following are true... moved to position 3 of 3');
    bar.run((actions) => actions.moveNodeTo('a', 'g', 0));
    expect(bar.said()).toBe('Title moved into All of the following are true..., position 1 of 2');
    bar.run((actions) => actions.toggleCombinator('g'));
    bar.run((actions) => actions.moveNodeTo('b', 'g', 0));
    expect(bar.said()).toBe('Status moved into Any of the following are true..., position 1 of 3');
    bar.run((actions) => actions.moveNodeTo('b', 'root', 0));
    expect(bar.said()).toBe('Status moved into Filters, position 1 of 2');
    bar.run((actions) => actions.moveNodeTo('b', 'root', 2));
    expect(bar.said()).toBe('Status moved to position 2 of 2');
  });

  it('stays quiet when the change handler takes the node away', () => {
    const drop: NonNullable<FiltersProps['onBeforeQueryChange']> = (next) => {
      next.rules.splice(0);
    };
    const bar = setup({ onBeforeQueryChange: drop });

    bar.run((actions) => actions.moveNode('a', 1));
    bar.run(() => {});
    expect(bar.said()).toBe('');

    const other = setup({ onBeforeQueryChange: drop, defaultQuery: createFilterQuery([group]) });
    other.run((actions) => actions.toggleCombinator('g'));
    expect(other.onChange).toHaveBeenCalledTimes(1);
  });

  it('ignores edits that change nothing', () => {
    const bar = setup();

    bar.run((actions) => {
      actions.updateRule('missing', { value: 'y' });
      actions.removeNode('missing');
      actions.duplicateNode('missing');
      actions.moveNode('a', -1);
      actions.moveNodeTo('missing', 'root', 0);
      actions.copyNodeTo('missing', 'root', 0);
      actions.wrapNodeInGroup('missing');
      actions.unwrapGroup('a');
      actions.setCombinator('root', 'and');
      actions.toggleCombinator('a');
      actions.openAmend('missing', 'value');
      actions.announce('');
    });
    bar.run((actions) => actions.setCombinator('root', 'or'));
    bar.run((actions) => actions.clearQuery());
    expect(bar.said()).toBe('0 filters applied');
    bar.run((actions) => actions.clearQuery());

    expect(bar.reasons()).toEqual(['combinator', 'clear']);
  });

  it('announces the group sentence on a combinator change', () => {
    const bar = setup();

    bar.run((actions) => actions.setCombinator('g', 'and'));
    expect(bar.said()).toBe('All of the following are true...');
    bar.run((actions) => actions.setCombinator('g', 'or'));
    expect(bar.said()).toBe('Any of the following are true...');
    bar.run((actions) => actions.announce('Hello'));
    expect(bar.said()).toBe('Hello');
  });

  it('says nothing when the change is vetoed', () => {
    const bar = setup({ onBeforeQueryChange: () => false });
    const ids: string[] = [];

    bar.run((actions) => {
      actions.addRule({ ...a, id: 'd' });
      ids.push(actions.addGroup());
      actions.removeNode('a');
      actions.duplicateNode('a');
      actions.moveNode('a', 1);
      actions.moveNodeTo('a', 'g', 0);
      actions.copyNodeTo('a', 'g', 0);
      actions.wrapNodeInGroup('a');
      actions.unwrapGroup('g');
      actions.setCombinator('g', 'and');
      actions.toggleCombinator('g');
      actions.clearQuery();
    });

    expect(ids).toEqual(['']);
    expect(bar.said()).toBe('');
    expect(bar.onChange).not.toHaveBeenCalled();
  });

  it.each([{ disabled: true }, { readOnly: true }])('refuses every edit when %o', (lock) => {
    const bar = setup(lock);
    const ids: string[] = [];

    bar.run((actions) => {
      actions.addRule({ ...a, id: 'd' });
      ids.push(actions.addGroup());
      actions.updateRule('a', { value: 'y' });
      actions.removeNode('a');
      actions.duplicateNode('a');
      actions.negateRule('a');
      actions.moveNode('a', 1);
      actions.moveNodeTo('a', 'g', 0);
      actions.copyNodeTo('a', 'g', 0);
      actions.wrapNodeInGroup('a');
      actions.unwrapGroup('g');
      actions.setCombinator('g', 'and');
      actions.toggleCombinator('g');
      actions.clearQuery();
      actions.openCreate();
      actions.openAmend('a', 'value');
      actions.dispatchDraft({ type: 'openCreate' });
      actions.dispatchDraft({ type: 'close' });
    });

    expect(ids).toEqual(['']);
    expect(bar.onChange).not.toHaveBeenCalled();
  });

  it('keeps a stale handler locked after the bar turns read only', () => {
    const bar = setup();
    const stale = bar.actions();
    bar.update({ readOnly: true });

    act(() => stale.forEach((actions) => actions.removeNode('a')));

    expect(bar.onChange).not.toHaveBeenCalled();
  });

  it('writes a finished draft into the query once', () => {
    const bar = setup();

    bar.run((actions) => actions.openAmend('a', 'value'));
    bar.run((actions) => actions.dispatchDraft({ type: 'commit', value: 'new' }));
    expect(bar.query()?.rules.at(0)).toMatchObject({ value: 'new' });

    bar.run((actions) =>
      actions.dispatchDraft({
        type: 'openAmend',
        ruleId: 'a',
        step: 'value',
        path: ['title'],
        operator: null,
        value: 'z',
      }),
    );
    bar.run((actions) => actions.dispatchDraft({ type: 'commit' }));
    expect(bar.query()?.rules.at(0)).toMatchObject({ operator: '', value: 'z' });

    bar.run((actions) => actions.openCreate());
    bar.run((actions) =>
      actions.dispatchDraft({ type: 'selectField', path: [], defaultOperator: null }),
    );
    bar.run((actions) => actions.closeDraft());
    expect(bar.ids()).toEqual(['a', 'b', 'g']);
    bar.run((actions) => expect(actions.getDraft()).toBeNull());
  });

  it('drops a finished draft when the bar locks before it lands', () => {
    const bar = setup();
    bar.run((actions) => actions.openCreate());

    act(() => {
      bar
        .actions()
        .forEach((actions) =>
          actions.dispatchDraft({ type: 'selectField', path: ['title'], defaultOperator: 'is' }),
        );
      bar.update({ readOnly: true });
    });

    expect(bar.ids()).toEqual(['a', 'b', 'g']);
  });

  it('exposes headless helpers and translated operators', () => {
    const bar = setup({ operatorLabels: { contains: 'has' } });

    bar.run((actions) => {
      const title = actions.index.all.map((entry) => entry.field).slice(0, 1);
      for (const field of title) {
        const operators = actions.resolveOperators(field);
        expect(operators.at(0)?.label).toBe('has');
        expect(actions.resolveEditor(field, operators.at(0))).toBeDefined();
      }
      expect(actions.getQuery().rules).toHaveLength(3);
      expect(actions.nextId()).not.toBe(actions.nextId());
    });
  });

  it('reports no field for a rule the schema no longer has', () => {
    const lost = createFilterRule({ id: 'z', path: ['gone'], operator: 'is' });
    const bar = setup({ defaultQuery: createFilterQuery([lost, a]) });

    bar.run((actions) => actions.updateRule('a', { operator: 'is' }));
    bar.run((actions) => actions.removeNode('z'));

    expect(bar.onChange.mock.calls.map(([, details]) => details.field?.id)).toEqual([
      'title',
      undefined,
    ]);
  });

  it('refuses a change when the bar locks while the change is being worked out', () => {
    const onChange = vi.fn<Change>();
    const bar = { armed: false, lock: () => {} };
    const locking: FilterField = {
      id: 'title',
      label: 'Title',
      operators: () => {
        bar.lock();
        return [{ value: 'contains', label: 'contains' }];
      },
    };
    const Negate = () => {
      const actions = useFilterActions();
      return <button onClick={() => actions.negateRule('a')}>negate</button>;
    };
    const Bar = () => {
      const [readOnly, setReadOnly] = useState(false);
      useEffect(() => {
        bar.lock = () => {
          if (bar.armed) flushSync(() => setReadOnly(true));
        };
      }, []);
      return (
        <Filters
          fields={[locking]}
          defaultQuery={createFilterQuery([a])}
          onQueryChange={onChange}
          readOnly={readOnly}
        >
          <Negate />
        </Filters>
      );
    };
    render(<Bar />);
    bar.armed = true;

    screen.getByRole('button', { name: 'negate' }).click();

    expect(onChange).not.toHaveBeenCalled();
  });

  it('rebuilds the index when the schema changes', () => {
    const bar = setup();

    bar.update({ fields: [{ id: 'title', label: 'Heading' }] });

    bar.run((actions) => expect(actions.index.roots.map((f) => f.label)).toEqual(['Heading']));
  });
});

describe('filters schema warnings', () => {
  const bad: FilterField[] = [
    { id: 'dup', label: 'A', defaultOperator: 'nope' },
    { id: 'dup', label: 'B' },
    { id: '', label: 'C' },
  ];

  it('warns about a broken schema in development', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<Filters fields={bad} />);

    expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
      expect.stringContaining('duplicate sibling field ids'),
      expect.stringContaining('non-empty id'),
      expect.stringContaining('defaultOperator'),
    ]);
    warn.mockRestore();
  });

  it('stays quiet in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(<Filters fields={[{ id: '', label: 'D' }]} />);

    expect(warn).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
    warn.mockRestore();
  });
});

const rows = createFilterQuery([a, b, c]);
const chip = (name: RegExp) => screen.getByRole('group', { name });
const press = (name: RegExp, key: string, extra: { altKey?: boolean } = {}) =>
  fireEvent.keyDown(chip(name), { key, ...extra });

const Focus = () => {
  const { id, segment } = useFilterFocus();
  return <output>{`${id}:${segment}`}</output>;
};

describe('filters chip row keyboard', () => {
  const show = (props: Partial<FiltersProps> = {}) => {
    const onChange = vi.fn<Change>();
    render(<Filters fields={fields} defaultQuery={rows} onQueryChange={onChange} {...props} />);
    return onChange;
  };

  it('arrows, Home and End walk the chips', () => {
    show();
    chip(/^Title contains/).focus();

    press(/^Title contains/, 'ArrowRight');
    expect(chip(/^Status/)).toHaveFocus();
    press(/^Status/, 'ArrowLeft');
    expect(chip(/^Title contains/)).toHaveFocus();
    press(/^Title contains/, 'End');
    expect(chip(/incomplete/)).toHaveFocus();
    press(/incomplete/, 'Home');
    expect(chip(/^Title contains/)).toHaveFocus();
    press(/^Title contains/, 'ArrowLeft');
    expect(chip(/^Title contains/)).toHaveFocus();
    press(/^Title contains/, 'a');
    expect(chip(/^Title contains/)).toHaveFocus();
  });

  it('mirrors the arrows in right to left text', () => {
    const onChange = show();
    chip(/^Title contains/).style.direction = 'rtl';
    chip(/^Title contains/).focus();

    press(/^Title contains/, 'ArrowLeft', { altKey: true });
    expect(onChange.mock.calls.flatMap(([query]) => query.rules).map((node) => node.id)).toEqual([
      'b',
      'a',
      'c',
    ]);
    press(/^Title contains/, 'ArrowRight', { altKey: true });
    press(/^Title contains/, 'ArrowLeft');
    expect(chip(/^Status/)).toHaveFocus();
  });

  it('reorders with Alt and the arrows', () => {
    const onChange = show();

    press(/^Status/, 'ArrowRight', { altKey: true });
    press(/^Status/, 'ArrowLeft', { altKey: true });

    expect(onChange).toHaveBeenCalledTimes(2);
    press(/^Status/, 'x', { altKey: true });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('deletes with Delete and Backspace and focuses the neighbour', async () => {
    show();

    press(/^Title contains/, 'Delete');
    await waitFor(() => expect(chip(/^Status/)).toHaveFocus());
    press(/incomplete/, 'Backspace');
    await waitFor(() => expect(chip(/^Status/)).toHaveFocus());

    expect(screen.queryByRole('group', { name: /incomplete/ })).not.toBeInTheDocument();
  });

  it('survives unmounting before the focus move', async () => {
    const view = render(<Filters fields={fields} defaultQuery={rows} />);

    press(/^Title contains/, 'Delete');
    view.unmount();
    await act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));

    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
  });

  it('ignores keys that did not start on a chip', () => {
    const onChange = show();

    fireEvent.keyDown(screen.getByRole('toolbar'), { key: 'Delete' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'contains' }), { key: 'Delete' });
    const text = chip(/^Title contains/).firstChild;
    if (text?.firstChild) fireEvent.keyDown(text.firstChild, { key: 'Delete' });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps a read-only bar navigable but unchangeable', () => {
    const onChange = show({ readOnly: true, showClear: true });
    chip(/^Title contains/).focus();

    press(/^Title contains/, 'ArrowRight', { altKey: true });
    press(/^Title contains/, 'Delete');
    press(/^Title contains/, 'Enter');
    press(/^Title contains/, 'ArrowRight');

    expect(chip(/^Status/)).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('toolbar')).toHaveAttribute(
      'aria-description',
      'Read only. These filters cannot be changed.',
    );
    expect(screen.getByRole('button', { name: 'Clear' })).toHaveAttribute('aria-disabled', 'true');
  });

  it.each([
    [/^Title contains/, 'Enter', 'a:value'],
    [/incomplete/, ' ', 'c:operator'],
  ])('resumes the flow of %s with %j', async (name, key, focus) => {
    const onChange = vi.fn<Change>();
    render(
      <Filters fields={fields} defaultQuery={rows} onQueryChange={onChange}>
        <Harness />
      </Filters>,
    );

    fireEvent.keyDown(chip(name), { key });

    await waitFor(() => expect(document.querySelector('output')).toHaveTextContent(focus));
  });

  it('leaves Enter alone on a chip whose field is gone', () => {
    render(
      <Filters fields={[]} query={createFilterQuery([a])}>
        <Harness />
      </Filters>,
    );

    fireEvent.keyDown(chip(/^title$/), { key: 'Enter' });

    expect(document.querySelector('output')).toHaveTextContent('null:null');
  });

  it('tolerates custom chips that drop parts of the wiring', () => {
    const onChange = show({
      renderChip: (rule) => {
        const custom = (
          <div
            role="group"
            aria-label={`custom ${rule.id}`}
            data-slot="filter-chip"
            data-rule-id={rule.id === 'b' ? undefined : rule.id === 'c' ? 'gone' : rule.id}
            tabIndex={0}
          />
        );
        return rule.id === 'a' ? createPortal(custom, document.body) : custom;
      },
    });

    press(/custom a/, 'Delete');
    press(/custom b/, 'Delete');
    press(/custom c/, 'Enter');

    expect(onChange).not.toHaveBeenCalled();
  });
});

/** The chip row composed by hand, so the focus store can be read beside it. */
const Harness = () => {
  return (
    <>
      <FiltersRow />
      <Focus />
    </>
  );
};
