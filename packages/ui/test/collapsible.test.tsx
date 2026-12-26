import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@repo/ui/components/collapsible';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const Details = ({
  disabled,
  onOpenChange,
}: {
  disabled?: boolean;
  onOpenChange?: (open: boolean) => void;
}) => (
  <Collapsible disabled={disabled} onOpenChange={onOpenChange}>
    <CollapsibleTrigger>Details</CollapsibleTrigger>
    <CollapsibleContent>Hidden notes</CollapsibleContent>
  </Collapsible>
);

describe('Collapsible', () => {
  it('shows and hides its content from mouse and keyboard', async () => {
    const onOpenChange = vi.fn();
    render(<Details onOpenChange={onOpenChange} />);
    const trigger = screen.getByRole('button', { name: 'Details' });
    expect(screen.queryByText('Hidden notes')).not.toBeInTheDocument();

    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Hidden notes')).toBeVisible();

    await userEvent.keyboard('{Enter}');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
  });

  it('stays closed when disabled', async () => {
    const onOpenChange = vi.fn();
    render(<Details disabled onOpenChange={onOpenChange} />);

    await userEvent.click(screen.getByRole('button'));

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.queryByText('Hidden notes')).not.toBeInTheDocument();
  });
});
