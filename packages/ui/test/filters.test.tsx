import { Filters, type FiltersProps } from '@repo/ui/components/filters/filters';
import { createFilterQuery, createFilterRule } from '@repo/ui/components/filters/filters-query';
import type {
  FilterField,
  FilterOption,
  FilterQuery,
} from '@repo/ui/components/filters/filters-types';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

const fields: FilterField[] = [
  { id: 'title', label: 'Title', type: 'text' },
  {
    id: 'status',
    label: 'Status',
    type: 'select',
    options: [
      { value: 'todo', label: 'To do' },
      { value: 'done', label: 'Done' },
    ],
  },
  {
    id: 'labels',
    label: 'Labels',
    type: 'multiselect',
    options: [
      { value: 'bug', label: 'Bug' },
      { value: 'ui', label: 'Interface' },
      { value: 'none', label: 'No label', exclusive: true },
    ],
  },
];

const titleRule = createFilterRule({
  id: 'a',
  path: ['title'],
  operator: 'contains',
  value: 'crash',
});
const statusRule = createFilterRule({ id: 'b', path: ['status'], operator: 'is', value: 'todo' });
const seed = createFilterQuery([titleRule, statusRule]);

type Change = NonNullable<FiltersProps['onQueryChange']>;

const Harness = ({
  initial = seed,
  onChange,
  ...props
}: Omit<FiltersProps, 'fields' | 'query' | 'onQueryChange'> & {
  initial?: FilterQuery;
  onChange?: Change;
}) => {
  const [query, setQuery] = useState(initial);
  return (
    <Filters
      {...props}
      fields={fields}
      query={query}
      onQueryChange={(next, details) => {
        setQuery(next);
        onChange?.(next, details);
      }}
    />
  );
};

type ChangeSpy = ReturnType<typeof vi.fn<Change>>;

/** The query of the newest change. */
const lastQuery = (onChange: ChangeSpy): FilterQuery | undefined =>
  onChange.mock.calls.flatMap(([query]) => query).at(-1);

/** The details of the newest change. */
const lastDetails = (onChange: ChangeSpy): Parameters<Change>[1] | undefined =>
  onChange.mock.calls.flatMap(([, details]) => details).at(-1);

describe('Filters', () => {
  it('draws one named chip per rule with its operator and resolved value', () => {
    render(<Harness />);

    expect(screen.getByRole('group', { name: 'Title contains crash' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Status is To do' })).toBeInTheDocument();
  });

  it('removes a rule from the chip menu', async () => {
    const onChange = vi.fn<Change>();
    render(<Harness onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Title filter options' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /remove/i }));

    expect(lastQuery(onChange)?.rules).toEqual([statusRule]);
    expect(lastDetails(onChange)?.reason).toBe('remove');
    expect(lastDetails(onChange)?.field?.id).toBe('title');
    expect(screen.queryByRole('group', { name: /^Title/ })).not.toBeInTheDocument();
  });

  it('clears the whole query', async () => {
    const onChange = vi.fn<Change>();
    render(<Harness showClear onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(lastQuery(onChange)?.rules).toEqual([]);
    expect(lastDetails(onChange)?.reason).toBe('clear');
    expect(screen.queryByRole('group', { name: /status/i })).not.toBeInTheDocument();
  });

  it('adds an incomplete rule when an attribute is picked', async () => {
    const onChange = vi.fn<Change>();
    render(<Harness initial={createFilterQuery()} onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: /add filter/i }));
    await userEvent.click(await screen.findByRole('option', { name: 'Status' }));

    expect(lastDetails(onChange)?.reason).toBe('add');
    expect(lastQuery(onChange)?.rules).toEqual([
      expect.objectContaining({ type: 'rule', path: ['status'], operator: '' }),
    ]);
  });

  it('changes the operator from the chip', async () => {
    const onChange = vi.fn<Change>();
    render(<Harness onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'contains' }));
    await userEvent.click(await screen.findByRole('option', { name: 'does not contain' }));

    expect(lastQuery(onChange)?.rules.at(0)).toMatchObject({
      operator: 'not_contains',
      value: 'crash',
    });
    expect(lastDetails(onChange)?.reason).toBe('update');
  });

  it('commits edited text on Enter', async () => {
    const onChange = vi.fn<Change>();
    render(<Harness onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'crash' }));
    const input = await screen.findByDisplayValue('crash');
    await userEvent.clear(input);
    await userEvent.type(input, 'freeze{Enter}');

    expect(lastQuery(onChange)?.rules.at(0)).toMatchObject({ value: 'freeze' });
    expect(screen.getByRole('group', { name: 'Title contains freeze' })).toBeInTheDocument();
  });

  it('picks another option for a select field', async () => {
    const onChange = vi.fn<Change>();
    render(<Harness onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'To do' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Done' }));

    expect(lastQuery(onChange)?.rules.at(1)).toMatchObject({ value: 'done' });
    expect(screen.getByRole('group', { name: 'Status is Done' })).toBeInTheDocument();
  });

  it('lets an exclusive option replace the other picks', async () => {
    const onChange = vi.fn<Change>();
    const initial = createFilterQuery([
      createFilterRule({ id: 'l', path: ['labels'], operator: 'has_any_of', value: ['bug'] }),
    ]);
    render(<Harness initial={initial} onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Bug' }));
    await userEvent.click(await screen.findByRole('option', { name: /interface/i }));
    expect(lastQuery(onChange)?.rules.at(0)).toMatchObject({ value: ['bug', 'ui'] });

    await userEvent.click(screen.getByRole('option', { name: /no label/i }));
    expect(lastQuery(onChange)?.rules.at(0)).toMatchObject({ value: ['none'] });
  });

  it('keeps showing the controlled query when the parent ignores a change', async () => {
    const onChange = vi.fn<Change>();
    render(<Filters fields={fields} query={seed} onQueryChange={onChange} showClear />);

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('group', { name: 'Status is To do' })).toBeInTheDocument();
  });

  it('lets onBeforeQueryChange veto a change', async () => {
    const onChange = vi.fn<Change>();
    render(<Harness showClear onChange={onChange} onBeforeQueryChange={() => false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('group', { name: 'Status is To do' })).toBeInTheDocument();
  });

  it('opens an attribute picker with an empty message for an empty schema', async () => {
    render(<Filters fields={[]} />);

    await userEvent.click(screen.getByRole('button', { name: /add filter/i }));

    expect(await screen.findByText('No results')).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  it('keeps a chip for a rule whose field an empty schema no longer has', () => {
    render(<Filters fields={[]} query={createFilterQuery([titleRule])} />);

    expect(screen.getByRole('group', { name: 'title' })).toBeInTheDocument();
  });

  it('loads async options only once the value menu opens', async () => {
    const loadOptions = vi.fn(async (): Promise<FilterOption[]> => [
      { value: 'ada', label: 'Ada Lovelace' },
    ]);
    const onChange = vi.fn<Change>();
    render(
      <Filters
        fields={[{ id: 'owner', label: 'Owner', type: 'select', loadOptions }]}
        defaultQuery={createFilterQuery([
          createFilterRule({ id: 'o', path: ['owner'], operator: 'is', value: 'bob' }),
        ])}
        onQueryChange={onChange}
      />,
    );
    expect(loadOptions).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'bob' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Ada Lovelace' }));

    expect(loadOptions).toHaveBeenCalledWith('', expect.objectContaining({ cursor: undefined }));
    expect(lastQuery(onChange)?.rules.at(0)).toMatchObject({ value: 'ada' });
    await waitFor(() =>
      expect(screen.getByRole('group', { name: 'Owner is Ada Lovelace' })).toBeInTheDocument(),
    );
  });

  it('shows a retry after a failed load', async () => {
    const loadOptions = vi
      .fn<() => Promise<FilterOption[]>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([{ value: 'ada', label: 'Ada Lovelace' }]);
    render(
      <Filters
        fields={[{ id: 'owner', label: 'Owner', type: 'select', loadOptions }]}
        defaultQuery={createFilterQuery([
          createFilterRule({ id: 'o', path: ['owner'], operator: 'is', value: 'bob' }),
        ])}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'bob' }));
    expect(await screen.findAllByText('Could not load')).not.toHaveLength(0);
    await userEvent.click(screen.getByText('Retry'));

    expect(await screen.findByRole('option', { name: 'Ada Lovelace' })).toBeInTheDocument();
  });

  it('opens the advanced builder with a row per rule', async () => {
    render(<Harness variant="advanced" />);

    await userEvent.click(
      screen.getByRole('button', { name: /advanced filter, 2 filters applied/i }),
    );

    const dialog = await screen.findByRole('dialog', { name: 'Advanced filter' });
    expect(dialog).toHaveTextContent('Title');
    expect(dialog).toHaveTextContent('Status');
  });
});
