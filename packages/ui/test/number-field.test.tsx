import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
  NumberFieldScrubArea,
} from '@repo/ui/components/number-field';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

type FieldProps = React.ComponentProps<typeof NumberField>;

const Quantity = (props: FieldProps) => (
  <NumberField {...props}>
    <NumberFieldScrubArea label="Quantity" />
    <NumberFieldGroup>
      <NumberFieldDecrement aria-label="Decrease" />
      <NumberFieldInput />
      <NumberFieldIncrement aria-label="Increase" />
    </NumberFieldGroup>
  </NumberField>
);

describe('NumberField', () => {
  it('labels its input through the scrub area', () => {
    render(<Quantity defaultValue={5} />);

    expect(screen.getByLabelText('Quantity')).toHaveValue('5');
  });

  it('steps the value with the buttons', async () => {
    const onValueChange = vi.fn();
    render(<Quantity defaultValue={5} step={2} onValueChange={onValueChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Increase' }));
    expect(screen.getByLabelText('Quantity')).toHaveValue('7');
    expect(onValueChange).toHaveBeenLastCalledWith(7, expect.anything());

    await userEvent.click(screen.getByRole('button', { name: 'Decrease' }));
    expect(screen.getByLabelText('Quantity')).toHaveValue('5');
  });

  it('stops at min and max', () => {
    render(<Quantity value={10} min={10} max={10} />);

    expect(screen.getByRole('button', { name: 'Increase' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Decrease' })).toBeDisabled();
  });

  it('passes its size to the parts', () => {
    const { container } = render(<Quantity size="lg" />);

    expect(container.querySelector('[data-slot="number-field"]')).toHaveAttribute(
      'data-size',
      'lg',
    );
    expect(container.querySelector('[data-slot="number-field-group"]')).toHaveClass('h-9');
  });

  it.each([
    ['NumberFieldGroup', NumberFieldGroup],
    ['NumberFieldInput', NumberFieldInput],
    ['NumberFieldIncrement', NumberFieldIncrement],
    ['NumberFieldDecrement', NumberFieldDecrement],
    ['NumberFieldScrubArea', () => <NumberFieldScrubArea label="Quantity" />],
  ])('%s throws outside a NumberField', (name, Part) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Part />)).toThrow(`${name} must be used within a NumberField`);
    vi.restoreAllMocks();
  });

  it('falls back to the default size when given none', () => {
    const { container } = render(<Quantity size={null} />);

    expect(container.querySelector('[data-slot="number-field-group"]')).toHaveClass('h-8');
  });

  it('shows its own cursor while the label is scrubbed', async () => {
    render(<Quantity defaultValue={5} />);
    const label = screen.getByText('Quantity');
    // jsdom has no Pointer Lock API, and a refused lock hides the cursor.
    document.body.requestPointerLock = () => Promise.resolve();

    fireEvent.pointerDown(label, { button: 0, pointerType: 'mouse' });

    await waitFor(() =>
      expect(document.querySelector('svg[viewBox="0 0 24 14"]')).toBeInTheDocument(),
    );
    fireEvent.pointerUp(label);
  });
});
