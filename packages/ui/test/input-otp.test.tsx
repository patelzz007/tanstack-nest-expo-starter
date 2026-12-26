import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from '@repo/ui/components/input-otp';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Code = ({
  onChange,
  onComplete,
  disabled,
}: {
  onChange?: (value: string) => void;
  onComplete?: (value: string) => void;
  disabled?: boolean;
}) => (
  <InputOTP
    aria-label="Code"
    maxLength={4}
    pattern="^[0-9]*$"
    onChange={onChange}
    onComplete={onComplete}
    disabled={disabled}
  >
    <InputOTPGroup>
      <InputOTPSlot index={0} data-testid="slot-0" />
      <InputOTPSlot index={1} data-testid="slot-1" />
    </InputOTPGroup>
    <InputOTPSeparator />
    <InputOTPGroup>
      <InputOTPSlot index={2} data-testid="slot-2" />
      <InputOTPSlot index={3} data-testid="slot-3" />
    </InputOTPGroup>
  </InputOTP>
);

const slots = () => [0, 1, 2, 3].map((index) => screen.getByTestId(`slot-${index}`).textContent);

describe('InputOTP', () => {
  beforeAll(() => {
    // input-otp probes for password-manager badges with a timer; jsdom lacks this API.
    document.elementFromPoint = () => null;
  });

  it('spreads typed digits across the slots and completes once full', async () => {
    const onComplete = vi.fn();
    render(<Code onComplete={onComplete} />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Code' }), '1234');

    expect(slots()).toEqual(['1', '2', '3', '4']);
    expect(onComplete).toHaveBeenCalledWith('1234');
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('rejects characters outside the pattern and supports Backspace', async () => {
    const onChange = vi.fn();
    render(<Code onChange={onChange} />);
    const input = screen.getByRole('textbox');

    await userEvent.type(input, 'a12');
    await userEvent.keyboard('{Backspace}');

    expect(input).toHaveValue('1');
    expect(onChange.mock.lastCall?.at(0)).toBe('1');
  });

  it('marks the slot that will receive the next digit', async () => {
    render(<Code />);

    await userEvent.type(screen.getByRole('textbox'), '1');

    expect(screen.getByTestId('slot-1')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('slot-0')).toHaveAttribute('data-active', 'false');
  });

  it('accepts nothing when disabled', async () => {
    render(<Code disabled />);

    await userEvent.type(screen.getByRole('textbox'), '12');

    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(slots()).toEqual(['', '', '', '']);
  });
});

describe('InputOTPSlot beyond the code length', () => {
  it('renders an empty, inactive slot', () => {
    render(
      <InputOTP aria-label="Code" maxLength={1}>
        <InputOTPSlot index={4} data-testid="spare" />
      </InputOTP>,
    );

    expect(screen.getByTestId('spare')).toBeEmptyDOMElement();
    expect(screen.getByTestId('spare')).not.toHaveAttribute('data-active');
  });
});
