import { PhoneInput } from '@repo/ui/components/phone-input';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

type Props = React.ComponentProps<typeof PhoneInput>;

const Controlled = ({ onChange, ...props }: Props) => {
  const [value, setValue] = useState<Props['value']>();
  return (
    <PhoneInput
      {...props}
      aria-label="Phone"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
};

describe('PhoneInput', () => {
  it('reports the number in E.164 form for the default country', async () => {
    const onChange = vi.fn();
    render(<Controlled defaultCountry="US" onChange={onChange} />);

    await userEvent.type(screen.getByLabelText('Phone'), '4155552671');

    expect(onChange).toHaveBeenLastCalledWith('+14155552671');
  });

  it('reports an empty string once the number is cleared', async () => {
    const onChange = vi.fn();
    render(<Controlled defaultCountry="US" onChange={onChange} />);

    await userEvent.type(screen.getByLabelText('Phone'), '41');
    await userEvent.clear(screen.getByLabelText('Phone'));

    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('searches countries by name and switches the calling code', async () => {
    const onChange = vi.fn();
    render(<Controlled defaultCountry="US" onChange={onChange} />);

    await userEvent.click(screen.getByRole('combobox', { name: 'Country' }));
    await userEvent.type(await screen.findByPlaceholderText('e.g. United States'), 'germ');

    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent('Germany+49');

    await userEvent.click(screen.getByRole('option', { name: /germany/i }));
    await userEvent.type(screen.getByLabelText('Phone'), '30123456');

    expect(onChange).toHaveBeenLastCalledWith('+4930123456');
  });

  it('says so when no country matches', async () => {
    render(<Controlled />);

    await userEvent.click(screen.getByRole('combobox', { name: 'Country' }));
    await userEvent.type(await screen.findByPlaceholderText('e.g. United States'), 'zzzz');

    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No country found.')).toBeInTheDocument();
  });

  it('disables both the country trigger and the number input', () => {
    render(<Controlled disabled />);

    expect(screen.getByLabelText('Phone')).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Country' })).toBeDisabled();
  });
});
