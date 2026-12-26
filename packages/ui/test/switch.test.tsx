import { Switch } from '@repo/ui/components/switch';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('Switch', () => {
  it('toggles with click and Space and reports each change', async () => {
    const onCheckedChange = vi.fn();
    render(<Switch aria-label="Wifi" onCheckedChange={(checked) => onCheckedChange(checked)} />);
    const control = screen.getByRole('switch', { name: 'Wifi' });

    await userEvent.click(control);
    expect(control).toBeChecked();
    expect(onCheckedChange).toHaveBeenLastCalledWith(true);

    await userEvent.keyboard(' ');
    expect(control).not.toBeChecked();
    expect(onCheckedChange).toHaveBeenLastCalledWith(false);
  });

  it('cannot be toggled when disabled', async () => {
    const onCheckedChange = vi.fn();
    render(
      <Switch aria-label="Wifi" disabled onCheckedChange={(checked) => onCheckedChange(checked)} />,
    );

    await userEvent.click(screen.getByRole('switch'));

    expect(screen.getByRole('switch')).not.toBeChecked();
    expect(screen.getByRole('switch')).toHaveAttribute('aria-disabled', 'true');
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it('supports a small size', () => {
    render(<Switch aria-label="Wifi" size="sm" />);

    expect(screen.getByRole('switch')).toHaveAttribute('data-size', 'sm');
  });
});
