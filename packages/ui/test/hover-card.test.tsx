import { HoverCard, HoverCardContent, HoverCardTrigger } from '@repo/ui/components/hover-card';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Preview = ({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) => (
  <HoverCard onOpenChange={onOpenChange}>
    <HoverCardTrigger href="/ada" delay={0} closeDelay={0}>
      @ada
    </HoverCardTrigger>
    <HoverCardContent>Wrote the first program.</HoverCardContent>
  </HoverCard>
);

const gone = () =>
  waitFor(() => expect(screen.queryByText('Wrote the first program.')).not.toBeInTheDocument());

describe('HoverCard', () => {
  it('previews on hover and hides on leave, keeping the trigger a link', async () => {
    const onOpenChange = vi.fn();
    render(<Preview onOpenChange={onOpenChange} />);
    const link = screen.getByRole('link', { name: '@ada' });
    expect(link).toHaveAttribute('href', '/ada');

    await userEvent.hover(link);
    expect(await screen.findByText('Wrote the first program.')).toBeInTheDocument();
    await userEvent.unhover(link);

    await gone();
    expect(onOpenChange.mock.lastCall?.at(0)).toBe(false);
  });

  it('closes on Escape', async () => {
    render(<Preview />);
    await userEvent.hover(screen.getByRole('link'));
    await screen.findByText('Wrote the first program.');

    await userEvent.keyboard('{Escape}');

    await gone();
  });
});
