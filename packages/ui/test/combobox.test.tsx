import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
  ComboboxTrigger,
  ComboboxValue,
  useComboboxAnchor,
} from '@repo/ui/components/combobox';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const frameworks = ['React', 'Solid', 'Vue'];

const Picker = ({
  onValueChange,
  disabled,
}: {
  onValueChange?: (value: string | null) => void;
  disabled?: boolean;
}) => (
  <Combobox items={frameworks} onValueChange={onValueChange}>
    <ComboboxInput aria-label="Framework" showClear disabled={disabled} />
    <ComboboxContent>
      <ComboboxEmpty>No framework.</ComboboxEmpty>
      <ComboboxList>
        {(item: string) => (
          <ComboboxItem key={item} value={item}>
            {item}
          </ComboboxItem>
        )}
      </ComboboxList>
    </ComboboxContent>
  </Combobox>
);

const input = () => screen.getByRole('combobox', { name: 'Framework' });

describe('Combobox', () => {
  it('filters options and selects one by click', async () => {
    const onValueChange = vi.fn();
    render(<Picker onValueChange={onValueChange} />);

    await userEvent.type(input(), 'sol');
    expect(await screen.findAllByRole('option')).toHaveLength(1);
    await userEvent.click(screen.getByRole('option', { name: 'Solid' }));

    expect(onValueChange).toHaveBeenLastCalledWith('Solid', expect.anything());
    expect(input()).toHaveValue('Solid');
  });

  it('selects with the keyboard and marks the choice on reopen', async () => {
    render(<Picker />);

    await userEvent.type(input(), 'vu');
    await screen.findByRole('option', { name: 'Vue' });
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    await userEvent.keyboard('{ArrowDown}');

    expect(await screen.findByRole('option', { name: 'Vue' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('shows the empty message when nothing matches', async () => {
    render(<Picker />);

    await userEvent.type(input(), 'zzz');

    expect(await screen.findByText('No framework.')).toBeInTheDocument();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });

  it('clears the selection', async () => {
    const onValueChange = vi.fn();
    const { container } = render(<Picker onValueChange={onValueChange} />);
    await userEvent.type(input(), 're');
    await userEvent.click(await screen.findByRole('option', { name: 'React' }));
    const clear = container.querySelector('[data-slot="combobox-clear"]');
    expect(clear).toBeInTheDocument();

    if (clear) await userEvent.click(clear);

    expect(onValueChange).toHaveBeenLastCalledWith(null, expect.anything());
    expect(input()).toHaveValue('');
  });

  it('cannot be opened when disabled', async () => {
    render(<Picker disabled />);

    await userEvent.click(input());

    expect(input()).toBeDisabled();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });
});

const Tags = ({ onValueChange }: { onValueChange: (value: string[]) => void }) => {
  const anchor = useComboboxAnchor();
  return (
    <Combobox
      multiple
      items={frameworks}
      defaultValue={['React', 'Vue']}
      onValueChange={onValueChange}
    >
      <ComboboxChips ref={anchor}>
        <ComboboxValue>
          {(values: string[]) => (
            <>
              {values.map((value) => (
                <ComboboxChip key={value} showRemove={value !== 'Vue'}>
                  {value}
                </ComboboxChip>
              ))}
              <ComboboxChipsInput aria-label="Tags" />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxList>
          <ComboboxGroup items={frameworks}>
            <ComboboxLabel>Libraries</ComboboxLabel>
            <ComboboxCollection>
              {(item: string) => (
                <ComboboxItem key={item} value={item}>
                  {item}
                </ComboboxItem>
              )}
            </ComboboxCollection>
          </ComboboxGroup>
          <ComboboxSeparator />
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};

describe('Combobox composition', () => {
  it('removes a chip and lists grouped options anchored to the chips', async () => {
    const onValueChange = vi.fn();
    const { container } = render(<Tags onValueChange={onValueChange} />);
    const removers = container.querySelectorAll('[data-slot="combobox-chip-remove"]');
    expect(removers).toHaveLength(1);

    for (const remover of removers) await userEvent.click(remover);
    expect(onValueChange).toHaveBeenLastCalledWith(['Vue'], expect.anything());

    await userEvent.click(screen.getByRole('combobox', { name: 'Tags' }));
    await userEvent.keyboard('{ArrowDown}');
    expect(await screen.findByRole('group', { name: 'Libraries' })).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(document.querySelector('[data-slot="combobox-content"]')).toHaveAttribute(
      'data-chips',
      'true',
    );
  });

  it('can offer a standalone trigger and no built-in one', async () => {
    const { container } = render(
      <Combobox items={frameworks}>
        <ComboboxTrigger aria-label="Open list">Pick</ComboboxTrigger>
        <ComboboxInput aria-label="Framework" showTrigger={false} />
        <ComboboxContent>
          <ComboboxList>
            {(item: string) => (
              <ComboboxItem key={item} value={item}>
                {item}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );
    expect(container.querySelector('[data-slot="input-group-button"]')).toBeNull();

    await userEvent.click(screen.getByText('Pick'));

    expect(await screen.findAllByRole('option')).toHaveLength(3);
  });
});
