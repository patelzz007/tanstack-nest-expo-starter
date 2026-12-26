import { Separator } from '@repo/ui/components/separator';
import { render, screen } from '@testing-library/react';

describe('Separator', () => {
  it('is a horizontal separator by default', () => {
    render(<Separator />);

    expect(screen.getByRole('separator')).toHaveAttribute('aria-orientation', 'horizontal');
  });

  it('can be vertical', () => {
    render(<Separator orientation="vertical" />);

    expect(screen.getByRole('separator')).toHaveAttribute('aria-orientation', 'vertical');
    expect(screen.getByRole('separator')).toHaveAttribute('data-orientation', 'vertical');
  });
});
