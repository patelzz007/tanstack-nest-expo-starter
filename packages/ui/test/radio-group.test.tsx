import { RadioGroup, RadioGroupItem } from '@repo/ui/components/radio-group';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Plans = ({ onValueChange }: { onValueChange?: (value: string) => void }) => (
  <RadioGroup
    aria-label="Plan"
    defaultValue="free"
    onValueChange={(value: string) => onValueChange?.(value)}
  >
    <RadioGroupItem value="free" aria-label="Free" />
    <RadioGroupItem value="pro" aria-label="Pro" />
    <RadioGroupItem value="legacy" aria-label="Legacy" disabled />
  </RadioGroup>
);

describe('RadioGroup', () => {
  it('starts on the default choice', () => {
    render(<Plans />);

    expect(screen.getByRole('radiogroup', { name: 'Plan' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Pro' })).not.toBeChecked();
  });

  it('selects exactly one item on click', async () => {
    const onValueChange = vi.fn();
    render(<Plans onValueChange={onValueChange} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Pro' }));

    expect(onValueChange).toHaveBeenCalledWith('pro');
    expect(screen.getByRole('radio', { name: 'Pro' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Free' })).not.toBeChecked();
  });

  it('selects with the arrow keys', async () => {
    const onValueChange = vi.fn();
    render(<Plans onValueChange={onValueChange} />);

    await userEvent.tab();
    await userEvent.keyboard('{ArrowDown}');

    expect(screen.getByRole('radio', { name: 'Pro' })).toBeChecked();
    expect(onValueChange).toHaveBeenCalledWith('pro');
  });

  it('ignores clicks on a disabled item', async () => {
    const onValueChange = vi.fn();
    render(<Plans onValueChange={onValueChange} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Legacy' }));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked();
  });
});
