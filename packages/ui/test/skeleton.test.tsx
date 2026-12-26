import { Skeleton } from '@repo/ui/components/skeleton';
import { render, screen } from '@testing-library/react';

describe('Skeleton', () => {
  it('pulses and accepts sizing classes', () => {
    render(<Skeleton title="placeholder" className="h-4 w-20" />);

    expect(screen.getByTitle('placeholder')).toHaveClass('animate-pulse', 'h-4', 'w-20');
  });

  it('forwards aria attributes so the loading region can be announced', () => {
    render(<Skeleton role="status" aria-label="Loading profile" />);

    expect(screen.getByRole('status', { name: 'Loading profile' })).toBeInTheDocument();
  });
});
