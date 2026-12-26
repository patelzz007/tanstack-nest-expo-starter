import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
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

    expect(onValueChange.mock.lastCall?.[0]).toBe('Solid');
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

    expect(onValueChange.mock.lastCall?.[0]).toBeNull();
    expect(input()).toHaveValue('');
  });

  it('cannot be opened when disabled', async () => {
    render(<Picker disabled />);

    await userEvent.click(input());

    expect(input()).toBeDisabled();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
  });
});
