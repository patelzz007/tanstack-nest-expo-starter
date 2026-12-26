import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from '@repo/ui/components/native-select';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Fruit = ({
  disabled,
  onChange,
  size,
}: {
  disabled?: boolean;
  onChange?: (value: string) => void;
  size?: 'sm';
}) => (
  <NativeSelect
    aria-label="Fruit"
    disabled={disabled}
    size={size}
    onChange={(event) => onChange?.(event.target.value)}
  >
    <NativeSelectOptGroup label="Citrus">
      <NativeSelectOption value="lime">Lime</NativeSelectOption>
      <NativeSelectOption value="lemon">Lemon</NativeSelectOption>
    </NativeSelectOptGroup>
  </NativeSelect>
);

describe('NativeSelect', () => {
  it('reports the chosen option', async () => {
    const onChange = vi.fn();
    render(<Fruit onChange={onChange} />);

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Fruit' }), 'lemon');

    expect(onChange).toHaveBeenCalledWith('lemon');
    expect(screen.getByRole('group', { name: 'Citrus' })).toBeInTheDocument();
  });

  it('cannot be changed when disabled', async () => {
    const onChange = vi.fn();
    render(<Fruit disabled onChange={onChange} />);

    await userEvent.selectOptions(screen.getByRole('combobox'), 'lemon');

    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('applies the small size to the select', () => {
    render(<Fruit size="sm" />);

    expect(screen.getByRole('combobox')).toHaveAttribute('data-size', 'sm');
  });
});
