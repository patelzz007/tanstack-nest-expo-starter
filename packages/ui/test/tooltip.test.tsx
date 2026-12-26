import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@repo/ui/components/tooltip';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Hint = ({ onClick }: { onClick?: () => void }) => (
  <TooltipProvider>
    <Tooltip>
      <TooltipTrigger onClick={onClick}>Save</TooltipTrigger>
      <TooltipContent>Saves your work</TooltipContent>
    </Tooltip>
  </TooltipProvider>
);

describe('Tooltip', () => {
  it('appears when the trigger is hovered', async () => {
    render(<Hint />);
    expect(screen.queryByText('Saves your work')).not.toBeInTheDocument();

    await userEvent.hover(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saves your work')).toBeVisible();
  });

  it('appears on keyboard focus and hides on Escape', async () => {
    render(<Hint />);

    await userEvent.tab();
    expect(await screen.findByText('Saves your work')).toBeVisible();

    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByText('Saves your work')).not.toBeInTheDocument());
  });

  it('does not get in the way of the trigger click', async () => {
    const onClick = vi.fn();
    render(<Hint onClick={onClick} />);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
