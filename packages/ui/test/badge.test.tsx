import { Badge } from '@repo/ui/components/badge';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('Badge', () => {
  it('applies variant, size and radius', () => {
    render(
      <>
        <Badge>New</Badge>
        <Badge variant="destructive" size="xl" radius="full">
          Failed
        </Badge>
      </>,
    );

    expect(screen.getByText('New')).toHaveClass('bg-primary', 'h-5', 'rounded-sm');
    expect(screen.getByText('Failed')).toHaveClass('bg-destructive', 'h-6', 'rounded-full');
    expect(screen.getByText('Failed')).not.toHaveClass('bg-primary');
  });

  it('can render as an interactive element that keeps its styling', async () => {
    const onClick = vi.fn();
    render(
      <Badge render={<button type="button" />} onClick={onClick}>
        Filter
      </Badge>,
    );
    const button = screen.getByRole('button', { name: 'Filter' });

    await userEvent.click(button);

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute('data-slot', 'badge');
  });
});
